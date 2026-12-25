import { stream } from './stream.mjs'
import { lstatSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { assetStem } from './asset-name.mjs'
import { installRecording, mediaSource, validateTrack } from './recordings.mjs'
import { download } from './media-http.mjs'
import { practiceCue, publicCue, readTrackSheet, resolveReview } from './sheets.mjs'
import { sheetIssues } from '../src/editor/sheet-rules.mjs'

const route = /^\/__editor\/tracks(?:\/(pjsk-\d+)(?:\/(audio|cover))?)?$/
const uid = /^(?:draft:(?:0|[1-9]\d*)|added:[a-f0-9-]{8}(?:-[a-f0-9-]{4}){3}-[a-f0-9]{12})$/
const fields = ['line', 'kind', 'label', 'at', 'end', 'hits']
const reject = (status, message) => Object.assign(new Error(message), { status })

function catalog(root) {
  const json = path => JSON.parse(readFileSync(new URL('source/' + path + '.json', root), 'utf8'))
  const site = json('site')
  const songs = new Map(json('catalog').songs.map(song => [song.id, song]))
  const tracks = site.tracks.map(track => {
    const song = songs.get(track.id)
    const stem = assetStem(song)
    if (track.file !== stem + '.m4a') throw new Error(track.id + ' 全曲名称不匹配')
    return { ...track, song, stem }
  })
  const { calls, other } = json('locales/' + site.defaultLocale)
  return { tracks, defaultId: site.defaultTrack, calls, other, teams: site.teams }
}

function send(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(data))
}

async function body(req) {
  if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? '')) throw reject(415, '请求必须使用 JSON')
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 512 * 1024) throw reject(413, '谱面数据超出大小限制')
    chunks.push(chunk)
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) }
  catch { throw reject(400, '谱面数据无法读取') }
}

function checkRows(rows, draft) {
  if (!Array.isArray(rows) || rows.length > 3000) throw reject(400, '事件列表无效')
  const ids = new Set()
  return rows.map(row => {
    const { id, cue } = row ?? {}
    if (typeof id !== 'string' || !uid.test(id) || ids.has(id) ||
      id.startsWith('draft:') && !draft.cues[Number(id.slice(6))] || !cue || Object.keys(cue).some(k => !fields.includes(k)) ||
      typeof cue.kind !== 'string' || typeof cue.label !== 'string' || cue.label.length > 500 ||
      cue.hits !== undefined && (!Array.isArray(cue.hits) || cue.hits.length > 512)) throw reject(400, '事件 ID 或字段无效')
    ids.add(id)
    return { id, cue: publicCue(cue) }
  }).sort((a, b) => a.cue.at - b.cue.at)
}

function revised(data, rows, note) {
  const { draft, review, refs } = data
  const { edits, rows: previousRows } = resolveReview(draft, review, refs)
  // 按调谱台实际显示的内容比较，避免保存时改写其他行和旧的补加记录。
  const previous = new Map(previousRows.map(r => [r.id, practiceCue(r.cue)]))
  const updated = new Map(rows.map(r => [r.id, r.cue]))
  const reason = '手工调谱：' + (note || '复听练习录音后调整。')
  const withReason = old => old?.basis
    ? (old.basis.split('\n').includes(reason) ? old.basis : old.basis + '\n' + reason)
    : reason
  const changes = new Map(edits)
  for (const [i, original] of draft.cues.entries()) {
    const id = 'draft:' + i
    const next = updated.get(id)
    if (isDeepStrictEqual(previous.get(id), next)) continue
    const old = edits.get(i)
    const { at, kind } = original
    const metadata = { basis: withReason(old), refs: old?.refs ?? [] }
    if (!next) changes.set(i, { at, kind, remove: true, ...metadata })
    else {
      const set = Object.fromEntries(fields.flatMap(k => isDeepStrictEqual(original[k], next[k]) ? [] : [[k, next[k] ?? null]]))
      changes.set(i, { at, kind, set, ...metadata })
    }
  }
  const oldAdditions = new Map((review.additions ?? []).map(item => [item.id, item]))
  const nextAdditions = new Map()
  for (const { id, cue } of rows.filter(r => r.id.startsWith('added:'))) {
    const key = id.slice(6)
    const old = oldAdditions.get(key)
    nextAdditions.set(key, isDeepStrictEqual(previous.get(id), cue) && old ? old : { id: key, cue, basis: withReason(old), refs: old?.refs ?? [] })
  }
  const order = [...new Set([...oldAdditions.keys(), ...nextAdditions.keys()])]
  const additions = order.flatMap(id => nextAdditions.has(id) ? [nextAdditions.get(id)] : [])
  const { additions: _, ...rest } = review
  return { ...rest, changes: [...changes.values()], ...(additions.length ? { additions } : {}) }
}

export function editorApi(root = new URL('../', import.meta.url), { fetcher, env } = {}) {
  // Playback and waveform decoding share only in-flight work, even across a
  // rapid song change. Completed requests read directly from the local file.
  const pending = new Map()
  async function fetchRecording(track, file) {
    let bytes
    try {
      bytes = await download(track, mediaSource(track, env), fetcher)
    } catch (error) {
      throw reject(502, '本地缺少录音，无法读取线上版本。' + error.message.split('\n')[0])
    }
    const current = catalog(root).tracks.find(t => t.id === track.id)
    if (!current || ['file', 'sha256', 'bytes', 'duration'].some(k => current[k] !== track[k])) {
      throw reject(409, '下载期间录音清单已变化，请重新打开歌曲。')
    }
    try {
      installRecording(file, bytes)
    } catch (error) {
      if (error.code === 'EEXIST') throw reject(409, '下载期间本地出现同名录音，已保留原文件，请核对后重试。')
      throw reject(500, '无法保存全曲到 assets/，请检查磁盘空间、写入权限和文件系统是否支持硬链接。')
    }
  }
  return {
    name: 'sekaicaller-local-editor',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const path = (req.url ?? '').split('?')[0]
        if (!path.startsWith('/__editor/')) return next()
        try {
          if (!/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/i.test(req.headers.host ?? '')) throw reject(403, '仅允许从本机打开调谱工具')
          const match = route.exec(path)
          if (!match) throw reject(404, '没有这个调谱地址')
          const [, id, media] = match
          const { tracks, defaultId, calls, other, teams } = catalog(root)
          if (!id && req.method === 'GET') return send(res, 200, {
            defaultId, calls,
            tracks: tracks.map(({ id, song: { title, artist, aliases, units } }) => ({
              id, title, artist, aliases,
              teams: units.flatMap(key => [key, ...teams[key]]),
              units: units.map(key => key === 'other' ? other : teams[key][1]),
            })),
          })
          const track = tracks.find(t => t.id === id)
          if (!track) throw reject(404, '曲目未登记练习录音')
          if (media && ['GET', 'HEAD'].includes(req.method)) {
            if (media === 'cover') return stream(req, res, new URL('assets/covers/' + encodeURIComponent(track.stem) + '.webp', root), 'image/webp')
            if ((req.headers.origin && req.headers.origin !== 'http://' + req.headers.host) ||
                ['cross-site', 'same-site'].includes(req.headers['sec-fetch-site'])) {
              throw reject(403, '请在本机调谱台读取录音。')
            }
            validateTrack(track, track.song)
            const file = fileURLToPath(new URL('assets/' + encodeURIComponent(track.file), root))
            const local = lstatSync(file, { throwIfNoEntry: false })
            if (local && (!local.isFile() || local.size !== track.bytes)) {
              throw reject(409, '本地录音类型或大小与清单不符，请先备份并核对文件。')
            }
            if (!local) {
              const key = JSON.stringify([track.file, track.sha256, track.bytes, track.duration])
              if (!pending.has(key)) {
                pending.set(key, fetchRecording(track, file).finally(() => pending.delete(key)))
              }
              await pending.get(key)
            }
            if (!res.destroyed) return stream(req, res, file, 'audio/mp4')
            return
          }
          if (media || !['GET', 'PUT'].includes(req.method)) throw reject(405, '不支持此操作')
          const saving = req.method === 'PUT'
          if (saving && req.headers.origin && req.headers.origin !== 'http://' + req.headers.host) throw reject(403, '请在调谱工具页内保存')
          const payload = saving ? await body(req) : null
          const data = readTrackSheet(track, track.stem, root)
          const sections = data.review.sections ?? data.draft.sections
          if (!saving) return send(res, 200, {
            id, duration: track.duration, revision: data.revision, lines: data.lines, sections,
            references: data.references, review: data.review,
            rows: resolveReview(data.draft, data.review, data.refs).rows.map(({ id, cue }) => ({ id, cue: practiceCue(cue) })),
          })
          if (payload?.revision !== data.revision) throw reject(409, '谱面文件已在别处更新。请先复制或记下你的改动，再刷新加载新版本。')
          const rows = checkRows(payload.rows, data.draft)
          const issues = sheetIssues({ sections, cues: rows.map(r => r.cue) }, data.lines, track.duration, calls)
            .map(({ index, message }) => ({ id: rows[index]?.id, message }))
          if (issues.length) return send(res, 422, { issues })
          const note = typeof payload.note === 'string' ? payload.note.trim().replace(/\s+/g, ' ').slice(0, 240) : ''
          const review = revised(data, rows, note)
          if (payload.specialNote !== undefined) {
            if (typeof payload.specialNote !== 'string') throw reject(400, '特别说明须为 Markdown 文本')
            if (payload.specialNote.trim()) review.specialNote = payload.specialNote.replace(/\r\n?/g, '\n')
            else delete review.specialNote
          }
          resolveReview(data.draft, review, data.refs)
          if (!isDeepStrictEqual(review, data.review)) {
            const temp = new URL('review.' + randomUUID() + '.tmp', data.reviewPath)
            try {
              writeFileSync(temp, JSON.stringify(review, null, 2) + '\n', { flag: 'wx' })
              if (readTrackSheet(track, track.stem, root).revision !== data.revision) throw reject(409, '谱面文件刚被更新，已停止保存。')
              renameSync(temp, data.reviewPath)
            } finally {
              try { unlinkSync(temp) } catch (error) { if (error.code !== 'ENOENT') throw error }
            }
          }
          const saved = readTrackSheet(track, track.stem, root)
          return send(res, 200, { revision: saved.revision, review: saved.review })
        } catch (error) {
          if (!res.headersSent) send(res, error.status ?? 500, { error: error.message })
          else res.destroy()
        }
      })
    },
  }
}
