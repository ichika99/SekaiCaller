import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkRemote, download, readBytes } from './media-http.mjs'
import { recordingInfo } from './recordings.mjs'

const url = 'https://media.example.org/audio/fixture.m4a'
const audio = Buffer.alloc(4096)
for (const [offset, size, type] of [[0, 20, 'ftyp'], [20, 36, 'moov'], [28, 28, 'mvhd'], [56, 4040, 'mdat']]) {
  audio.writeUInt32BE(size, offset)
  audio.write(type, offset + 4)
}
audio.writeUInt32BE(1000, 48)
audio.writeUInt32BE(3200, 52)
const track = { id: 'pjsk-1', ...recordingInfo(audio) }

function respond(body = audio, range, type = 'audio/mp4') {
  const headers = new Headers({ 'Content-Type': type, 'Content-Length': body.length })
  if (range) headers.set('Content-Range', range)
  return new Response(body, { status: range ? 206 : 200, headers })
}

test('远端检查分别请求文件开头和末尾，完整模式再下载核对音频', async () => {
  const requests = []
  const fetcher = async (target, { method, headers, redirect, signal }) => {
    assert.equal(target, url)
    assert.equal(method, 'GET')
    assert.equal(redirect, 'error')
    assert(signal instanceof AbortSignal)
    requests.push(headers.Range)
    if (headers.Range === 'bytes=0-1023') return respond(audio.subarray(0, 1024), 'bytes 0-1023/4096')
    if (headers.Range === 'bytes=-1024') return respond(audio.subarray(3072), 'bytes 3072-4095/4096')
    return respond()
  }
  await checkRemote(track, url, { fetcher })
  assert.deepEqual(requests, ['bytes=0-1023', 'bytes=-1024'])
  requests.length = 0
  await checkRemote(track, url, { fetcher, full: true })
  assert.deepEqual(requests, ['bytes=0-1023', 'bytes=-1024', undefined])
  assert.deepEqual(await download(track, url, fetcher), audio)
})

test('阻止凭证、查询、片段、非 HTTPS、重定向与错误的媒体类型', async () => {
  for (const target of ['http://media.example.org', 'https://user:password@media.example.org', url + '?key=test', url + '#abc']) {
    await assert.rejects(download(track, target, () => assert.fail('不应发送请求')), /HTTPS/)
  }
  await assert.rejects(download(track, url, async () => Response.redirect(url)), /302/)
  await assert.rejects(download(track, url, async () => { throw TypeError('fetch failed') }), /网络/)
  await assert.rejects(download(track, url, async () => { throw new DOMException('', 'TimeoutError') }), /超时/)
  await assert.rejects(download(track, url, async () => respond(audio, null, 'text/html')), /Content-Type/)
})

test('拒绝忽略 Range、错位或错误的总长度、损坏的文件头及末尾响应', async () => {
  const check = fetcher => checkRemote(track, url, { fetcher })
  await assert.rejects(check(async () => respond()), /206/)
  await assert.rejects(check(async () => respond(audio.subarray(1, 1025), 'bytes 1-1024/4096')), /Content-Range/)
  await assert.rejects(check(async () => respond(audio.subarray(0, 1024), 'bytes 0-1023/4097')), /Content-Range/)
  await assert.rejects(check(async () => respond(Buffer.alloc(1024), 'bytes 0-1023/4096')), /M4A/)
  await assert.rejects(check(async () => respond(audio.subarray(0, 1024), 'bytes 0-1023/4096')), /3072/)
})

test('整曲校验拒绝同长度不同内容及错误时长', async () => {
  const corrupted = Buffer.from(audio)
  corrupted[2048]++
  await assert.rejects(download(track, url, async () => respond(corrupted)), /校验/)
  await assert.rejects(download({ ...track, duration: 2 }, url, async () => respond()), /时长/)
})

test('流式读取可兼容无长度响应，拒绝超量、截断及错误的声明大小', async () => {
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(audio.subarray(0, 256))
      controller.enqueue(audio.subarray(256))
      controller.close()
    },
  })
  assert.deepEqual(await readBytes(new Response(stream), audio.length), audio)
  await assert.rejects(readBytes(new Response(audio), audio.length + 1), /不完整/)
  await assert.rejects(readBytes(respond(), audio.length - 1), /长度/)
  await assert.rejects(readBytes(new Response(audio), 32 * 1024 * 1024 + 1), /限制/)
  let cancelled = false
  const unbounded = new Response(new ReadableStream({
    pull(controller) { controller.enqueue(audio) },
    cancel() { cancelled = true },
  }))
  await assert.rejects(readBytes(unbounded, 100), /长度/)
  assert(cancelled)
})
