import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import worker from './media-worker.mjs'
import { MockBucket } from './mock-bucket.mjs'

const publisher = 'a'.repeat(64)
const uploader = 'b'.repeat(64)
const sample = Buffer.from('\0\0\0\x0cftypM4A ')
const sha = createHash('sha256').update(sample).digest('hex')
const inbox = '/inbox/' + sha
const file = 'pjsk-368_アイムマイン 中文!.m4a'
const audio = '/audio/' + sha + '/' + encodeURIComponent(file)
const origin = 'https://worker.example'

function fixture() {
  const env = {
    PUBLISH_TOKEN: publisher, UPLOAD_TOKENS: JSON.stringify({ alice: uploader }),
    PUBLIC: new MockBucket(), STAGING: new MockBucket(),
  }
  const send = (method, path, token, extra = {}) => {
    const headers = new Headers({ Authorization: 'Bearer ' + token, 'Content-Type': 'audio/mp4',
      'Content-Length': String(sample.length), ...extra })
    if (!token) headers.delete('Authorization')
    const body = method === 'PUT' ? sample : undefined
    return worker.fetch(new Request(origin + path, { method, headers, body }), env)
  }
  return { env, send }
}

test('私有暂存、正式发布与元数据查询分别授权，不覆盖同名文件', async () => {
  const { send, env } = fixture()
  assert.equal((await send('GET', inbox, publisher)).status, 404)
  assert.equal((await send('HEAD', audio, publisher)).status, 404)
  assert.equal((await send('PUT', inbox, uploader)).status, 201)
  assert.equal((await send('PUT', inbox, uploader)).status, 412)
  assert.equal(env.PUBLIC.objects.size, 0)
  const pending = await send('GET', inbox, publisher)
  assert.equal(pending.headers.get('Cache-Control'), 'private, no-store')
  assert.deepEqual(Buffer.from(await pending.arrayBuffer()), sample)
  const writes = await Promise.all([send('PUT', audio, publisher), send('PUT', audio, publisher)])
  assert.deepEqual(writes.map(response => response.status).sort(), [201, 412])
  const object = env.PUBLIC.objects.get('audio/' + sha + '/' + file)
  assert.equal(object.httpMetadata.cacheControl, 'public, max-age=31536000, immutable')
  const head = await send('HEAD', audio, publisher)
  assert.equal(head.status, 200)
  assert.equal(head.body, null)
  assert.equal(head.headers.get('Content-Type'), 'audio/mp4')
  assert.equal(head.headers.get('Content-Length'), String(sample.length))
  assert.equal(head.headers.get('X-Audio-Bytes'), String(sample.length))
  assert.equal(head.headers.get('X-Audio-Sha256'), sha)
  object.checksums.sha256 = new ArrayBuffer(32)
  assert.equal((await send('HEAD', audio, publisher)).headers.get('X-Audio-Sha256'), '0'.repeat(64))
})

test('禁止无效令牌、跨角色操作、删除、列举及不安全路径', async () => {
  const { send, env } = fixture()
  for (const token of [undefined, 'x'.repeat(64), uploader]) {
    assert.equal((await send('GET', inbox, token)).status, 401)
    assert.equal((await send('PUT', audio, token)).status, 401)
    assert.equal((await send('HEAD', audio, token)).status, 401)
  }
  assert.equal((await send('PUT', inbox, publisher)).status, 401)
  for (const [method, path] of [['GET', audio], ['HEAD', inbox], ['DELETE', inbox], ['DELETE', audio]]) {
    assert.equal((await send(method, path, publisher)).status, 405)
  }
  for (const path of ['/audio/', '/inbox/', audio + '?bad', inbox + '/ignored', '/inbox/' + sha.toUpperCase(),
    ...['pjsk-0_a.m4a', 'pjsk-1_.m4a', 'pjsk-1_..%2Fz.m4a', 'pjsk-1_a%5Cb.m4a',
      'pjsk-1_%252F.m4a', 'pjsk-1_%ZZ.m4a', 'pjsk-1_a.m4a.js'].map(name => '/audio/' + sha + '/' + name)]) {
    assert.equal((await send('PUT', path, publisher)).status, 404, path)
  }
  env.UPLOAD_TOKENS = JSON.stringify({ alice: publisher })
  assert.equal((await send('PUT', audio, publisher)).status, 401)
  assert.equal((await send('PUT', inbox, publisher)).status, 401)
  delete env.UPLOAD_TOKENS
  assert.equal((await send('PUT', inbox, uploader)).status, 401)
  assert.equal((await send('HEAD', audio, publisher)).status, 404)
  env.PUBLISH_TOKEN = 'short'
  assert.equal((await send('PUT', audio, 'short')).status, 401)
  assert.equal(env.PUBLIC.objects.size + env.STAGING.objects.size, 0)
})

test('拒绝伪造长度、过大文件、错误类型和错误摘要，隐藏后端错误', async () => {
  const { send, env } = fixture()
  for (const [length, status] of [['', 411], ['0', 400], ['9', 400], ['1e2', 400], ['33554433', 413]]) {
    assert.equal((await send('PUT', audio, publisher, { 'Content-Length': length })).status, status)
  }
  assert.equal((await send('PUT', inbox, uploader, { 'Content-Type': 'text/html' })).status, 415)
  assert.equal((await send('PUT', inbox, uploader, { 'Content-Encoding': 'gzip' })).status, 415)
  const wrong = await send('PUT', inbox.replace(sha, 'f'.repeat(64)), uploader)
  assert.equal(wrong.status, 502)
  assert.equal(await wrong.text(), '')
  assert.equal(env.PUBLIC.objects.size + env.STAGING.objects.size, 0)
  env.PUBLIC.head = () => { throw Error(publisher) }
  const failure = await send('HEAD', audio, publisher)
  assert.equal(failure.status, 502)
  assert.equal(await failure.text(), '')
})
