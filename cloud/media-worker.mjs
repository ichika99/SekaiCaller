import { Buffer } from 'node:buffer'
import { timingSafeEqual } from 'node:crypto'
import { recordingRoute } from './recording-route.mjs'

const tokenFormat = /^[A-Za-z0-9_-]{32,128}$/
const limit = 32 * 1024 * 1024

// A missing publisher or a shared credential must never grant upload access.
function authorized(request, env, stagingUpload) {
  const token = /^Bearer ([A-Za-z0-9_-]{32,128})$/.exec(request.headers.get('Authorization'))?.[1]
  if (!token) return false
  const members = JSON.parse(env.UPLOAD_TOKENS ?? '{}')
  if (!members || typeof members !== 'object' || Array.isArray(members)) return false
  const uploaders = Object.values(members)
  const credentials = [env.PUBLISH_TOKEN, ...uploaders]
  if (credentials.some(value => typeof value !== 'string' || !tokenFormat.test(value)) ||
      new Set(credentials).size !== credentials.length) return false
  const matches = value => value.length === token.length && timingSafeEqual(Buffer.from(value), Buffer.from(token))
  return stagingUpload ? uploaders.some(matches) : matches(env.PUBLISH_TOKEN)
}

function route(url) {
  if (url.protocol !== 'https:' || url.search || url.hash) return
  const inbox = /^\/inbox\/([a-f0-9]{64})$/.exec(url.pathname)
  if (inbox) return { staging: true, sha256: inbox[1], key: url.pathname.slice(1) }
  return recordingRoute(url.pathname)
}

function reply(status, headers = {}, body = null) {
  return new Response(body, { status, headers: { 'Cache-Control': 'private, no-store', ...headers } })
}

async function handle(request, env) {
  const target = route(new URL(request.url))
  if (!target) return reply(404)
  const { staging, key, sha256 } = target
  const put = request.method === 'PUT'
  if (!put && request.method !== (staging ? 'GET' : 'HEAD')) return reply(405)
  if (!authorized(request, env, staging && put)) return reply(401)
  const bucket = staging ? env.STAGING : env.PUBLIC
  if (!put) {
    const object = staging ? await bucket.get(key) : await bucket.head(key)
    if (!object) return reply(404)
    if (!object.checksums.sha256 || !object.httpMetadata?.contentType) return reply(502)
    return reply(200, {
      'Content-Type': object.httpMetadata.contentType,
      'Content-Length': String(object.size),
      // Workers can recompute Content-Length for an empty HEAD body.
      'X-Audio-Bytes': String(object.size),
      'X-Audio-Sha256': Buffer.from(object.checksums.sha256).toString('hex'),
    }, staging ? object.body : null)
  }

  if (request.headers.get('Content-Type') !== 'audio/mp4' || request.headers.has('Content-Encoding')) return reply(415)
  const length = request.headers.get('Content-Length')
  if (!length) return reply(411)
  if (!/^[1-9]\d*$/.test(length)) return reply(400)
  if (Number(length) > limit) return reply(413)
  const bytes = await request.arrayBuffer()
  if (bytes.byteLength !== Number(length)) return reply(400)
  if (bytes.byteLength < 12 || Buffer.from(bytes, 4, 4).toString('latin1') !== 'ftyp') return reply(415)

  // Both preconditions are checked by R2 on the same write. No read-then-write race.
  const written = await bucket.put(key, bytes, {
    onlyIf: new Headers({ 'If-None-Match': '*' }),
    sha256,
    httpMetadata: {
      contentType: 'audio/mp4',
      cacheControl: staging ? 'private, no-store' : 'public, max-age=31536000, immutable',
    },
  })
  return reply(written ? 201 : 412)
}

export default {
  async fetch(request, env) {
    try {
      return await handle(request, env)
    } catch {
      // Never forward a binding error or a malformed secret to the caller.
      return reply(502)
    }
  },
}
