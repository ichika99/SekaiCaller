import { recordingRoute } from '../../cloud/recording-route.mjs'

function errorResponse(status, headers = {}) {
  return new Response(null, { status, headers: { 'Cache-Control': 'no-store', ...headers } })
}

// Convert one browser byte range into the R2 get() format without a preliminary HEAD.
function parseRange(value) {
  const parts = /^bytes=(\d*)-(\d*)$/i.exec(value)
  if (!parts) return null
  const start = Number(parts[1]), end = Number(parts[2])
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end)) return null
  if (!parts[1]) return end > 0 ? { suffix: end } : null
  if (!parts[2]) return { offset: start }
  if (end < start) return null
  return { offset: start, length: end - start + 1 }
}

async function serve(request, bucket, { key, sha256 }) {
  const etag = '"' + sha256 + '"'
  const head = request.method === 'HEAD'
  const notModified = request.headers.get('If-None-Match')?.split(',').some(item => {
    const tag = item.trim()
    return tag === '*' || tag === etag || tag === 'W/' + etag
  })
  const ifRange = request.headers.get('If-Range')
  const partial = !head && !notModified && request.headers.has('Range') && (!ifRange || ifRange === etag)
  const range = partial ? parseRange(request.headers.get('Range')) : undefined
  let object
  if (head || notModified || range === null) {
    object = await bucket.head(key)
  } else {
    try {
      object = await bucket.get(key, { range })
    } catch (error) {
      // R2 reports an unsatisfiable offset as error 10039. Get the actual size for 416.
      if (!range || !error.message?.endsWith('(10039)')) throw error
      object = await bucket.head(key)
    }
  }
  if (!object) return errorResponse(404)
  const checksum = new Uint8Array(object.checksums?.sha256)
  const digest = Array.from(checksum, byte => byte.toString(16).padStart(2, '0')).join('')
  if (digest !== sha256 || object.httpMetadata?.contentType !== 'audio/mp4' || !object.size) {
    await object.body?.cancel()
    return errorResponse(502)
  }

  const headers = { ETag: etag, 'Cache-Control': 'public, max-age=31536000, immutable' }
  if (notModified) return new Response(null, { status: 304, headers })
  headers['Content-Type'] = 'audio/mp4'
  headers['Accept-Ranges'] = 'bytes'
  headers['Content-Length'] = String(object.size)
  if (partial) {
    if (!object.body) return errorResponse(416, { 'Content-Range': 'bytes */' + object.size })
    const start = range.suffix ? Math.max(0, object.size - range.suffix) : range.offset
    const length = Math.min(range.length ?? object.size, object.size - start)
    headers['Content-Length'] = String(length)
    headers['Content-Range'] = 'bytes ' + start + '-' + (start + length - 1) + '/' + object.size
  }
  return new Response(head ? null : object.body, { status: partial ? 206 : 200, headers })
}

export async function onRequest({ request, env }) {
  if (!['GET', 'HEAD'].includes(request.method)) return errorResponse(405, { Allow: 'GET, HEAD' })
  const url = new URL(request.url)
  const target = recordingRoute(url.pathname)
  if (!target || url.search || url.hash) return errorResponse(404)
  if (!env.AUDIO) return errorResponse(503)
  try {
    return await serve(request, env.AUDIO, target)
  } catch {
    return errorResponse(502)
  }
}
