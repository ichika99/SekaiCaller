import { lstatSync } from 'node:fs'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { recordingRoute } from '../cloud/recording-route.mjs'
import { mediaSource, recordingKey } from './recordings.mjs'
import { stream } from './stream.mjs'

// Only serve registered versions. Build the upstream URL from the manifest,
// never from a client-supplied host, path, cookie or authorization header.
export function localAudio(getTracks, { dir = 'assets', fetcher = globalThis.fetch } = {}) {
  return async (req, res, next) => {
    if (!req.url.startsWith('/audio/')) return next()
    if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405, { Allow: 'GET, HEAD' }).end()
    const target = recordingRoute(req.url)
    const track = target && getTracks().find(t => recordingKey(t) === target.key)
    if (!track) return res.writeHead(404).end()

    const path = join(dir, track.file)
    const abort = new AbortController()
    try {
      const file = lstatSync(path, { throwIfNoEntry: false })
      if (file) {
        if (!file.isFile() || file.size !== track.bytes) return res.writeHead(409).end()
        return stream(req, res, path, 'audio/mp4')
      }

      // A seek or a change of track should also stop the upstream transfer.
      res.once('close', () => abort.abort())
      const headers = { 'accept-encoding': 'identity' }
      if (req.headers.range) headers.range = req.headers.range
      const upstream = await fetcher(mediaSource(track), {
        method: req.method, headers, redirect: 'error', signal: abort.signal,
      })
      const type = upstream.headers.get('content-type')?.split(';')[0]
      const partial = req.method === 'GET' && !!headers.range
      if (upstream.status !== (partial ? 206 : 200) || type !== 'audio/mp4' ||
          upstream.headers.get('etag') !== '"' + track.sha256 + '"') {
        await upstream.body?.cancel()
        if (upstream.status === 416) return res.writeHead(416, { 'Content-Range': 'bytes */' + track.bytes }).end()
        return res.writeHead(upstream.status === 404 ? 404 : 502).end()
      }
      const response = { 'cache-control': 'no-store' }
      for (const name of ['accept-ranges', 'content-length', 'content-range', 'content-type', 'etag']) {
        const value = upstream.headers.get(name)
        if (value) response[name] = value
      }
      res.writeHead(upstream.status, response)
      if (req.method === 'HEAD') return res.end()
      await pipeline(upstream.body, res)
    } catch (error) {
      if (res.destroyed) return
      if (res.headersSent) return res.destroy()
      console.error(track.id, '音频读取失败', error.message)
      res.writeHead(502).end()
    }
  }
}
