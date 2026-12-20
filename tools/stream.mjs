import { createReadStream, statSync } from 'node:fs'

export function stream(req, res, path, type) {
  const size = statSync(path).size
  const headers = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' }
  let start = 0, end = size - 1, status = 200
  if (req.headers.range) {
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range)
    if (!range || !range[1] && (!range[2] || Number(range[2]) === 0)) {
      res.writeHead(416, { 'Content-Range': 'bytes */' + size }).end()
      return
    }
    if (range[1]) {
      start = Number(range[1])
      if (range[2]) end = Math.min(end, Number(range[2]))
    } else start = Math.max(0, size - Number(range[2]))
    if (start > end) {
      res.writeHead(416, { 'Content-Range': 'bytes */' + size }).end()
      return
    }
    status = 206
    headers['Content-Range'] = `bytes ${start}-${end}/${size}`
  }
  res.writeHead(status, { ...headers, 'Content-Length': end - start + 1 })
  if (req.method === 'HEAD') return res.end()
  const input = createReadStream(path, { start, end })
  res.on('close', () => input.destroy())
  input.on('error', () => res.destroy())
  input.pipe(res)
}
