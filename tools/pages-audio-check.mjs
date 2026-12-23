import assert from 'node:assert/strict'
import { mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Writable } from 'node:stream'
import { finished } from 'node:stream/promises'
import { test } from 'node:test'
import { onRequest } from '../functions/audio/[[path]].js'
import worker from '../cloud/media-worker.mjs'
import { MockBucket } from '../cloud/mock-bucket.mjs'
import { checkRemote } from './media-http.mjs'
import { localAudio } from './local-audio.mjs'
import { recordingInfo, recordingKey } from './recordings.mjs'

const bytes = Buffer.alloc(4096)
for (const [offset, size, type] of [[0, 20, 'ftyp'], [20, 36, 'moov'], [28, 28, 'mvhd'], [56, 4040, 'mdat']]) {
  bytes.writeUInt32BE(size, offset)
  bytes.write(type, offset + 4)
}
bytes.writeUInt32BE(1000, 48)
bytes.writeUInt32BE(2800, 52)
for (let i = 64; i < bytes.length; i++) bytes[i] = i % 251
const track = { id: 'pjsk-1', file: 'pjsk-1_テスト 录音！.m4a', ...recordingInfo(bytes) }
const key = recordingKey(track)
const path = '/' + key.split('/').map(encodeURIComponent).join('/')
const site = 'https://sekaicaller.example'

async function fixture() {
  const bucket = new MockBucket()
  const token = 'x'.repeat(64)
  const publish = await worker.fetch(new Request('https://publish.example' + path, {
    method: 'PUT', body: bytes, headers: {
      Authorization: 'Bearer ' + token, 'Content-Type': 'audio/mp4', 'Content-Length': String(bytes.length),
    },
  }), { PUBLISH_TOKEN: token, PUBLIC: bucket })
  assert.equal(publish.status, 201)
  const calls = []
  const env = { AUDIO: {
    get(name, options) {
      calls.push(['get', name, options])
      return bucket.get(name, options)
    },
    head(name) {
      calls.push(['head', name])
      return bucket.head(name)
    },
  } }
  const fetcher = (url, init) => onRequest({ request: new Request(url, init), env })
  const read = (headers = {}, method = 'GET') => fetcher(site + path, { headers, method })
  return { calls, bucket, fetcher, read }
}

test('开发和预览使用同一路径，缺失时只向 Pages 转发已登记曲目的分段，不泄露请求凭证', async t => {
  const { fetcher, calls, bucket } = await fixture()
  const dir = mkdtempSync(join(tmpdir(), 'sekai-play-'))
  t.after(() => rmdirSync(dir))
  const serve = localAudio(() => [track], { dir, fetcher(url, init) {
    assert.equal(new URL(url).pathname, path)
    assert.equal(init.redirect, 'error')
    assert(!new Headers(init.headers).has('authorization'))
    assert(!new Headers(init.headers).has('cookie'))
    return fetcher(url, init)
  } })
  async function request(url, method = 'GET', range = 'bytes=-32') {
    const chunks = []
    const res = new Writable({ write(chunk, _, done) { chunks.push(chunk); done() } })
    res.writeHead = (status, headers) => {
      res.status = status
      res.headers = new Headers(headers)
      return res
    }
    const headers = { range, cookie: 'private', authorization: 'Bearer test' }
    await serve({ method, url, headers }, res, () => assert.fail('意外回退'))
    await finished(res)
    return { status: res.status, headers: res.headers, body: Buffer.concat(chunks) }
  }
  assert.equal((await request(path + '?arg')).status, 404)
  assert.equal((await request(path.replace(track.sha256, 'a'.repeat(64)))).status, 404)
  assert.equal((await request(path, 'PUT')).status, 405)
  assert.equal(calls.length, 0)
  const remote = await request(path)
  assert.equal(remote.status, 206)
  assert.equal(remote.headers.get('content-range'), 'bytes 4064-4095/4096')
  assert.deepEqual(remote.body, bytes.subarray(-32))
  assert.deepEqual(calls, [['get', key, { range: { suffix: 32 } }]])
  assert.equal((await request(path, 'HEAD')).status, 200)
  assert.equal((await request(path, 'GET', 'bytes=4096-')).status, 416)
  bucket.objects.clear()
  assert.equal((await request(path)).status, 404)
  calls.length = 0
  const file = join(dir, track.file)
  writeFileSync(file, bytes, { flag: 'wx' })
  try {
    assert.deepEqual((await request(path)).body, remote.body)
    writeFileSync(file, 'bad')
    assert.equal((await request(path)).status, 409)
    assert.equal(calls.length, 0)
  } finally {
    unlinkSync(file)
  }
})

test('正式上传的 M4A 直接通过同域 Pages 函数读取，兼容首尾和整曲发布检查', async () => {
  const { calls, fetcher, read } = await fixture()
  await checkRemote(track, site + path, { full: true, fetcher })
  assert.deepEqual(calls, [
    ['get', key, { range: { offset: 0, length: 1024 } }],
    ['get', key, { range: { suffix: 1024 } }],
    ['get', key, { range: undefined }],
  ])
  const head = await read({}, 'HEAD')
  assert.equal(head.status, 200)
  assert.equal(head.body, null)
  assert.deepEqual(calls.at(-1), ['head', key])
  assert.equal(head.headers.get('Accept-Ranges'), 'bytes')
  assert.equal(head.headers.get('Content-Length'), String(bytes.length))
  assert.equal(head.headers.get('Cache-Control'), 'public, max-age=31536000, immutable')
  const etag = head.headers.get('ETag')
  assert.equal(etag, '"' + track.sha256 + '"')
  assert.equal((await read({ 'If-None-Match': etag })).status, 304)
  assert.equal((await read({ 'If-Range': etag, Range: 'bytes=0-1' })).status, 206)
  assert.equal((await read({ 'If-Range': '"stale"', Range: 'bytes=0-1' })).status, 200)
})

test('拖动进度时按请求范围返回 206，末端越界截断，无法读取的区间返回 416', async () => {
  const { read } = await fixture()
  for (const [range, start, end] of [['0-0', 0, 0], ['300-400', 300, 400], ['4094-', 4094, 4095],
    ['-2', 4094, 4095], ['-9000', 0, 4095], ['4087-5000', 4087, 4095], ['0-', 0, 4095]]) {
    const response = await read({ Range: 'bytes=' + range })
    assert.equal(response.status, 206)
    assert.equal(response.headers.get('Content-Range'), 'bytes ' + start + '-' + end + '/4096')
    assert.equal(response.headers.get('Content-Length'), String(end - start + 1))
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes.subarray(start, end + 1))
  }
  for (const range of ['4096-', '4097-6000', '4-3', '-', '-0', '0-1,4-6', 'x']) {
    const response = await read({ Range: 'bytes=' + range })
    assert.equal(response.status, 416)
    assert.equal(response.headers.get('Content-Range'), 'bytes */4096')
    assert.equal(response.headers.get('Cache-Control'), 'no-store')
  }
})

test('公开接口不写入和列举，非法路径、暂存路径与缺失对象不会回退到页面', async () => {
  const { calls, bucket, fetcher, read } = await fixture()
  for (const method of ['PUT', 'POST', 'DELETE', 'PATCH']) assert.equal((await read({}, method)).status, 405)
  for (const bad of ['/audio/', '/inbox/' + track.sha256, path + '?bad', path + '/extra',
    path.replace('pjsk-1_', 'pjsk-1_%2F'), path.replace('pjsk-1_', 'pjsk-1_%252F'), path.replace('.m4a', '.txt')]) {
    assert.equal((await fetcher(site + bad)).status, 404)
  }
  assert.equal(calls.length, 0)
  const item = bucket.objects.get(key)
  item.checksums.sha256 = new ArrayBuffer(32)
  assert.equal((await read()).status, 502)
  bucket.objects.clear()
  assert.equal((await read()).status, 404)
  assert.equal((await read({ Range: 'bytes=-1024' })).status, 404)
  assert.equal((await onRequest({ request: new Request(site + path), env: {} })).status, 503)
})
