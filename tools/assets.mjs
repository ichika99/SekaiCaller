import { randomUUID } from 'node:crypto'
import { lstatSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import { setTimeout as delay } from 'node:timers/promises'
import { assetStem } from './asset-name.mjs'
import { installRecording, mediaSource, recordingInfo, validateTrack, verifyRecording } from './recordings.mjs'
import { download, checkRemote } from './media-http.mjs'
import { mediaApi, verifiedTracks } from './media-publish.mjs'

const commands = ['status', 'verify', 'info', 'pull', 'push', 'sync', 'publish', 'check-remote']
const project = fileURLToPath(new URL('../', import.meta.url))
const stat = path => lstatSync(path, { throwIfNoEntry: false })

// Only retry transport problems. A PUT can be replayed because the Worker
// requires create-only writes to a key derived from the complete digest.
async function fetchWithRetry(url, options) {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, options)
      if (attempt === 2 || ![408, 429, 500, 502, 503, 504].includes(response.status)) return response
      await response.body?.cancel()
    } catch (error) {
      if (attempt === 2 || !(error instanceof TypeError) || options.signal.aborted) throw error
    }
    await delay(500 * 2 ** attempt)
  }
}

function readLocal(path) {
  const entry = stat(path)
  if (!entry) return
  if (!entry.isFile()) throw Error('仅接受普通音频文件，拒绝符号链接')
  if (entry.size > 32 * 1024 * 1024) throw Error('音频超过 32 MiB')
  return readFileSync(path)
}

function updateInfo(path, raw, track, next) {
  // Compare parsed objects: a duration such as 208.0 round-trips through JSON as 208.
  const at = raw.indexOf('"id": "' + track.id + '"', raw.indexOf('"tracks"'))
  const start = raw.lastIndexOf('{', at)
  const end = raw.indexOf('\n    }', at)
  if (at < 0 || start < 0 || end < 0 || !isDeepStrictEqual(JSON.parse(raw.slice(start, end + 6)), track))
    throw Error('清单格式已变化，请手动更新以上字段')
  if (isDeepStrictEqual(track, next)) return
  const replacement = JSON.stringify(next, null, 2).replaceAll('\n', raw.includes('\r\n') ? '\r\n    ' : '\n    ')
  const tmp = path + '.' + randomUUID() + '.tmp'
  writeFileSync(tmp, raw.slice(0, start) + replacement + raw.slice(end + 6), { flag: 'wx' })
  try {
    if (!stat(path).isFile() || readFileSync(path, 'utf8') !== raw) throw Error('清单已变更，请重试')
    renameSync(tmp, path)
  } catch (error) {
    unlinkSync(tmp)
    throw error
  }
}

export async function runAssets([command, ...args], {
  root = project, env = process.env, fetcher = fetchWithRetry, log = console.log,
} = {}) {
  if (!commands.includes(command)) throw Error('可用操作 ' + commands.join(', '))
  const full = ['check-remote', 'publish'].includes(command) && args.includes('--full')
  const write = command === 'info' && args.includes('--write')
  const ids = args.filter(a => !(full && a === '--full' || write && a === '--write'))
  if (ids.some(id => !/^pjsk-[1-9]\d*$/.test(id)) || new Set(ids).size !== ids.length)
    throw Error('请使用不重复的歌曲编号，例如 pjsk-368')
  if (command === 'info' && ids.length !== 1) throw Error('info 需要一个歌曲编号')
  if (command === 'push' && !ids.length) throw Error('暂存上传必须明确指定歌曲编号')

  const dir = join(root, 'assets')
  if (!stat(dir)?.isDirectory()) throw Error('assets 必须是本地目录')
  const manifest = join(root, 'source/site.json')
  const raw = readFileSync(manifest, 'utf8')
  const site = JSON.parse(raw)
  const { songs } = JSON.parse(readFileSync(join(root, 'source/catalog.json'), 'utf8'))
  const catalog = new Map(songs.map(song => [song.id, song]))
  const tracks = new Map(site.tracks.map(t => [t.id, t]))
  if (catalog.size !== songs.length || tracks.size !== site.tracks.length || !tracks.size)
    throw Error('清单存在重复编号或没有已登记录音')

  if (command === 'info') {
    const [id] = ids
    const song = catalog.get(id)
    if (!song) throw Error('曲库缺少 ' + id)
    const file = assetStem(song) + '.m4a'
    const audio = readLocal(join(dir, file))
    if (!audio) throw Error('缺少 assets/' + file)
    const track = tracks.get(id)
    const next = { ...track, id, file, ...recordingInfo(audio) }
    validateTrack(next, song)
    log(JSON.stringify(next, null, 2))
    if (write) {
      if (!track) throw Error('仅可更新已登记音频，不自动开启练习')
      updateInfo(manifest, raw, track, next)
      log('已更新 ' + id + ' 的录音字段，请复核时间轴')
    }
    return
  }

  const selected = ids.length ? ids.map(id => {
    if (!tracks.has(id)) throw Error('未登记的歌曲 ' + id)
    return tracks.get(id)
  }) : site.tracks
  for (const track of site.tracks) validateTrack(track, catalog.get(track.id))

  const local = command === 'verify' || command === 'status'
  const publishing = command === 'publish' || command === 'sync'
  if (publishing && !env.R2_PUBLIC_URL?.trim()) throw Error('正式发布需要 R2_PUBLIC_URL')
  const api = command === 'push' || publishing ? mediaApi(env, command, fetcher) : null
  const previous = command === 'publish' && !full && env.R2_VERIFIED_TRACKS
    ? verifiedTracks(env.R2_VERIFIED_TRACKS) : null
  if (previous?.size === 0) log('无可用的已验证录音清单，本次将整曲回读')

  async function processTrack(track) {
    const path = join(dir, track.file)
    if (local || command === 'push') {
      const audio = readLocal(path)
      if (!audio) throw Error('缺少本地音频')
      verifyRecording(track, audio)
      if (local) return '一致'
      return await api.stage(track, audio) ? '已暂存' : '已在暂存区'
    }
    const url = mediaSource(track, env)
    if (command === 'pull') {
      const audio = readLocal(path)
      if (audio) {
        verifyRecording(track, audio)
        return '已在本地'
      }
      installRecording(path, await download(track, url, fetcher))
      return '已下载'
    }
    const audio = publishing && readLocal(path)
    if (audio) verifyRecording(track, audio)
    if (command === 'sync' && !audio) throw Error('首次同步需要已校验的本地录音')
    const added = publishing && await api.publish(track, url, audio)
    // The public endpoint does not exist before a project's first Pages deployment.
    if (command === 'sync') return added ? '已上传到 R2' : 'R2 已有'
    // R2 HEAD verifies size and checksum, but not the duration in the manifest.
    const recheck = previous ? !isDeepStrictEqual(previous.get(track.id), track) : !audio
    const whole = full || added || (publishing && recheck)
    await checkRemote(track, url, { full: whole, fetcher })
    return added ? '已上传并校验' : whole ? '整曲通过' : '分段通过'
  }

  // Limit concurrent downloads and avoid opening the entire library in memory.
  const counts = new Map()
  const queue = selected.values()
  const failures = []
  async function consume() {
    for (const track of queue) {
      if (failures.length && !local && command !== 'pull') return
      try {
        const result = await processTrack(track)
        counts.set(result, (counts.get(result) ?? 0) + 1)
        if (ids.length || result.startsWith('已上传')) log(track.id + ' ' + result)
      } catch (error) {
        log(track.id + ' ' + error.message)
        failures.push(track.id)
      }
    }
  }
  await Promise.all(Array.from({ length: local ? 1 : 4 }, consume))
  if (local && !ids.length) {
    const known = new Set(site.tracks.map(t => t.file))
    const extras = readdirSync(dir).filter(f => /\.m4a$/i.test(f) && !known.has(f))
    for (const name of extras) log('未登记，忽略 ' + name)
  }
  const mb = selected.reduce((sum, t) => sum + t.bytes, 0) / 1e6
  const summary = [...counts].map(([key, n]) => key + ' ' + n).join('，')
  log(`清单 ${selected.length} 首（${mb.toFixed(2)} MB） ${summary}，异常 ${failures.length}`)
  if (failures.length && command !== 'status') throw Error('操作未全部完成，请处理上述异常后重试')
}

if (process.argv[1] && !relative(process.argv[1], fileURLToPath(import.meta.url))) {
  runAssets(process.argv.slice(2)).catch(error => {
    console.error(error.message)
    process.exitCode = 1
  })
}
