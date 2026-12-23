import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import worker from '../cloud/media-worker.mjs'
import { MockBucket } from '../cloud/mock-bucket.mjs'
import { DEFAULT_MEDIA_ORIGIN, recordingInfo, recordingKey } from './recordings.mjs'
import { runAssets } from './assets.mjs'

const id = 'pjsk-1'
const title = 'テスト 录音'
const file = id + '_' + title + '.m4a'

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'sekai-media-'))
  const dir = join(root, 'assets')
  const source = join(root, 'source')
  mkdirSync(dir)
  mkdirSync(source)
  t.after(() => {
    for (const folder of [dir, source]) {
      for (const name of readdirSync(folder)) unlinkSync(join(folder, name))
      rmdirSync(folder)
    }
    rmdirSync(root)
  })
  const audio = Buffer.alloc(4096)
  for (const [at, length, type] of [[0,20,'ftyp'], [20,36,'moov'], [28,28,'mvhd'], [56,4040,'mdat']]) {
    audio.writeUInt32BE(length, at)
    audio.write(type, at + 4)
  }
  audio.writeUInt32BE(1000, 48)
  audio.writeUInt32BE(12500, 52)
  const track = { id, file, ...recordingInfo(audio) }
  const dst = join(dir, file)
  const manifest = join(source, 'site.json')
  const catalog = { songs: [{ id, title, gameId: 1 }, { id: 'pjsk-2', gameId: 2, title: '本地' }] }
  writeFileSync(dst, audio)
  writeFileSync(join(source, 'catalog.json'), JSON.stringify(catalog))
  writeFileSync(manifest, JSON.stringify({ tracks: [track] }, null, 2))
  const env = {
    R2_WORKER_URL: 'https://api.example', R2_PUBLIC_URL: 'https://cdn.example',
    R2_PUBLISH_TOKEN: 'p'.repeat(64), R2_UPLOAD_TOKEN: 'u'.repeat(64),
  }
  const bindings = {
    PUBLISH_TOKEN: env.R2_PUBLISH_TOKEN, UPLOAD_TOKENS: JSON.stringify({ contributor: env.R2_UPLOAD_TOKEN }),
    PUBLIC: new MockBucket(), STAGING: new MockBucket(),
  }
  const requests = []
  async function fetcher(url, options) {
    const { origin, pathname } = new URL(url)
    const headers = new Headers(options.headers)
    requests.push([options.method, pathname, headers.get('range')])
    assert.equal(options.redirect, 'error')
    if (origin === env.R2_WORKER_URL) {
      if (options.body) headers.set('content-length', options.body.length)
      return worker.fetch(new Request(url, { ...options, headers }), bindings)
    }
    assert.equal(origin, env.R2_PUBLIC_URL || DEFAULT_MEDIA_ORIGIN)
    assert(!headers.has('authorization'))
    const object = bindings.PUBLIC.objects.get(decodeURIComponent(pathname.slice(1)))
    if (!object) return new Response(null, { status: 404 })
    const { bytes } = object
    const range = headers.get('range')
    const result = { 'content-type': 'audio/mp4' }
    if (!range) return new Response(bytes, { headers: result })
    const start = range === 'bytes=-1024' ? bytes.length - 1024 : 0
    result['content-range'] = 'bytes ' + start + '-' + (start + 1023) + '/' + bytes.length
    return new Response(bytes.subarray(start, start + 1024), { status: 206, headers: result })
  }
  const logs = []
  const run = (...argv) => runAssets(argv, { env, root, fetcher, log: msg => logs.push(msg) })
  return { run, requests, logs, bindings, env, audio, dir, dst, track, manifest }
}

test('暂存、发布、CDN 校验、按需下载完整联调，重复执行不覆盖，也不携带密钥到 CDN', async t => {
  const { run, requests, bindings, audio, dst, track, logs } = fixture(t)
  await run('push', id)
  await run('push', id)
  assert.equal(bindings.STAGING.objects.size, 1)
  assert.equal(bindings.PUBLIC.objects.size, 0)
  unlinkSync(dst)
  await run('publish')
  assert.deepEqual(bindings.PUBLIC.objects.get(recordingKey(track)).bytes, audio)
  assert(requests.some(([, path]) => path.endsWith(encodeURIComponent(file))))
  assert.deepEqual(requests.slice(-3).map(r => r[2]), ['bytes=0-1023', 'bytes=-1024', null])
  requests.length = 0
  await run('publish')
  assert.deepEqual(requests.map(r => r[0]), ['HEAD', 'GET', 'GET', 'GET'])
  await run('pull', id)
  assert.deepEqual(readFileSync(dst), audio)
  requests.length = 0
  await run('pull')
  assert.equal(requests.length, 0)
  await run('publish')
  assert.deepEqual(requests.map(r => r[0]), ['HEAD', 'GET', 'GET'])
  await run('verify')
  assert(!logs.some(line => /Bearer|[pu]{32}/.test(line)))
})

test('首次同步只写入已校验的本地录音，重复运行不覆盖，也不依赖公开站点', async t => {
  const { run, requests, bindings, dst, audio, track } = fixture(t)
  await run('sync')
  assert.deepEqual(requests.map(r => r[0]), ['HEAD', 'PUT', 'HEAD'])
  assert.deepEqual(bindings.PUBLIC.objects.get(recordingKey(track)).bytes, audio)
  requests.length = 0
  await run('sync')
  assert.deepEqual(requests.map(r => r[0]), ['HEAD'])
  requests.length = 0
  unlinkSync(dst)
  await assert.rejects(run('sync'), /未全部完成/)
  assert.equal(requests.length, 0)
})

test('无本地音频时仅已核验且未变化的录音可省略整曲回读，手动全检始终生效', async t => {
  const { run, dir, dst, env, track, requests } = fixture(t)
  await run('sync')
  unlinkSync(dst)
  env.R2_VERIFIED_TRACKS = join(dir, 'verified.json')
  async function check(full, ...args) {
    requests.length = 0
    await run('publish', ...args)
    assert.deepEqual(requests.map(([method, , range]) => [method, range]), [
      ['HEAD', null], ['GET', 'bytes=0-1023'], ['GET', 'bytes=-1024'], ...(full ? [['GET', null]] : []),
    ])
  }
  await check(true)
  for (const invalid of ['{', '{}', JSON.stringify([track, track])]) {
    writeFileSync(env.R2_VERIFIED_TRACKS, invalid)
    await check(true)
  }
  for (const change of [
    { id: 'pjsk-2' }, { file: 'pjsk-1_old.m4a' }, { sha256: 'a'.repeat(64) }, { bytes: 1 }, { duration: 2 },
  ]) {
    writeFileSync(env.R2_VERIFIED_TRACKS, JSON.stringify([{ ...track, ...change }]))
    await check(true)
  }
  writeFileSync(env.R2_VERIFIED_TRACKS, JSON.stringify([track]))
  await check(false)
  await check(true, '--full')
})

test('已验证的正式对象遗失后仍从暂存补传并整曲回读', async t => {
  const { run, dir, dst, env, track, requests } = fixture(t)
  await run('push', id)
  unlinkSync(dst)
  env.R2_VERIFIED_TRACKS = join(dir, 'verified.json')
  writeFileSync(env.R2_VERIFIED_TRACKS, JSON.stringify([track]))
  requests.length = 0
  await run('publish')
  assert.deepEqual(requests.map(r => r[0]), ['HEAD', 'GET', 'PUT', 'HEAD', 'GET', 'GET', 'GET'])
  assert.deepEqual(requests.slice(-3).map(r => r[2]), ['bytes=0-1023', 'bytes=-1024', null])
})

test('本地音频缺失时也校验已发布版本的时长', async t => {
  const { run, manifest, dir, dst, env, track, logs } = fixture(t)
  await run('publish')
  unlinkSync(dst)
  env.R2_VERIFIED_TRACKS = join(dir, 'verified.json')
  writeFileSync(env.R2_VERIFIED_TRACKS, JSON.stringify([track]))
  writeFileSync(manifest, JSON.stringify({ tracks: [{ ...track, duration: 2 }] }))
  await assert.rejects(run('publish'), /未全部完成/)
  assert(logs.some(line => line.includes('时长不符')))
})

test('清单外文件不会上传或自动开通，批量参数在写入前检查', async t => {
  const { run, dir, requests, bindings, logs, audio } = fixture(t)
  writeFileSync(join(dir, 'pjsk-2_本地.m4a'), audio)
  await run('status')
  assert(logs.some(line => line.includes('未登记')))
  await assert.rejects(run('push'), /明确/)
  await assert.rejects(run('push', id, 'pjsk-2'), /未登记/)
  await assert.rejects(run('publish', '../bad'), /编号/)
  await assert.rejects(run('info', 'pjsk-2', '--write'), /不自动/)
  assert.equal(requests.length, 0)
  await run('publish')
  assert.equal(bindings.PUBLIC.objects.size, 1)
  assert.equal(bindings.STAGING.objects.size, 0)
})

test('本地冲突保留，损坏的下载不落盘，正式摘要冲突时停止', async t => {
  const { run, bindings, dir, audio, dst, track, requests } = fixture(t)
  await run('publish')
  requests.length = 0
  const edited = Buffer.from(audio)
  edited[2000]++
  writeFileSync(dst, edited)
  await assert.rejects(run('pull'), /未全部完成/)
  await assert.rejects(run('push', id), /未全部完成/)
  assert.deepEqual(readFileSync(dst), edited)
  assert.equal(requests.length, 0)
  unlinkSync(dst)
  const existing = bindings.PUBLIC.objects.get(recordingKey(track))
  existing.bytes = edited
  await assert.rejects(run('pull'), /未全部完成/)
  assert.deepEqual(readdirSync(dir), [])
  await assert.rejects(run('check-remote', '--full'), /未全部完成/)
  existing.checksums.sha256 = new ArrayBuffer(32)
  await assert.rejects(run('publish'), /未全部完成/)
  assert(!requests.some(r => r[0] === 'PUT'))
})

test('info 仅按明确授权更新已登记的录音信息，校验命令默认只读', async t => {
  const { run, manifest, dst, audio } = fixture(t)
  const old = readFileSync(manifest, 'utf8').replace('12.5', '12.0').replaceAll('\n', '\r\n')
  writeFileSync(manifest, old)
  audio[2000]++
  writeFileSync(dst, audio)
  await run('info', id)
  await assert.rejects(run('verify'), /未全部完成/)
  assert.equal(readFileSync(manifest, 'utf8'), old)
  await run('info', id, '--write')
  await run('verify')
  assert(!/(?<!\r)\n/.test(readFileSync(manifest, 'utf8')))
  assert.deepEqual(JSON.parse(readFileSync(manifest)).tracks[0], { id, file, ...recordingInfo(audio) })
})

test('下载和远程校验默认使用 Pages 公开地址，无需任何上传配置', async t => {
  const { run, env, audio, dst } = fixture(t)
  await run('sync')
  unlinkSync(dst)
  for (const name of Object.keys(env)) delete env[name]
  await run('check-remote', '--full')
  await run('pull', id)
  assert.deepEqual(readFileSync(dst), audio)
})

test('云端配置缺失、明文或错误目标在发出请求前失败', async t => {
  const { run, env, requests } = fixture(t)
  env.R2_WORKER_URL = env.R2_PUBLIC_URL
  await assert.rejects(run('publish'), /分开/)
  env.R2_WORKER_URL = 'http://api.example'
  await assert.rejects(run('push', id), /HTTPS/)
  env.R2_WORKER_URL = 'https://api.example'
  delete env.R2_PUBLIC_URL
  await assert.rejects(run('publish'), /R2_PUBLIC_URL/)
  await assert.rejects(run('sync'), /R2_PUBLIC_URL/)
  env.R2_WORKER_URL = DEFAULT_MEDIA_ORIGIN
  await assert.rejects(run('push', id), /分开/)
  env.R2_WORKER_URL = 'https://api.example'
  delete env.R2_UPLOAD_TOKEN
  await assert.rejects(run('push', id), /R2_UPLOAD_TOKEN/)
  env.R2_PUBLIC_URL = 'http://cdn.example'
  await assert.rejects(run('pull'), /未全部完成/)
  assert.equal(requests.length, 0)
})
