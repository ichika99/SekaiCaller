import { verifyRecording } from './recordings.mjs'

const maxBytes = 32 * 1024 * 1024

// Bound the actual stream even if the server omits or misreports Content-Length.
export async function readBytes(response, expectedSize) {
  const size = response.headers.get('content-length')
  if (!Number.isSafeInteger(expectedSize) || expectedSize < 1 || expectedSize > maxBytes ||
      (size !== null && size !== String(expectedSize)) || !response.body) {
    await response.body?.cancel()
    throw Error('音频响应长度不符或超出 32 MiB 限制')
  }
  const data = Buffer.alloc(expectedSize)
  let offset = 0
  for await (const chunk of response.body) {
    if (offset + chunk.length > expectedSize) throw Error('音频响应超出预期长度')
    data.set(chunk, offset)
    offset += chunk.length
  }
  if (offset !== expectedSize) throw Error('音频响应不完整')
  return data
}

async function getAudio(url, fetcher, size, range, contentRange) {
  const target = URL.canParse(url) && new URL(url)
  if (!target || target.protocol !== 'https:' || target.username || target.password || /[?#]/.test(url))
    throw Error('请配置不含凭证、参数和片段的 HTTPS 音频地址')

  const signal = AbortSignal.timeout(60_000)
  const headers = range ? { Range: range } : { 'Accept-Encoding': 'identity' }
  let response
  try {
    response = await fetcher(url, { method: 'GET', headers, redirect: 'error', signal })
  } catch (cause) {
    if (cause.name === 'TimeoutError') throw Error('远端音频请求超时', { cause })
    if (cause instanceof TypeError) throw Error('远端音频请求失败，请检查网络或重定向', { cause })
    throw cause
  }
  const reject = async message => {
    await response.body?.cancel()
    throw Error(message)
  }
  const expectedStatus = range ? 206 : 200
  if (response.status !== expectedStatus || response.redirected)
    return reject(`远端音频应返回 HTTP ${expectedStatus}，实际为 ${response.status}`)
  if (response.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'audio/mp4')
    return reject('远端音频 Content-Type 应为 audio/mp4')
  if (range && response.headers.get('content-range')?.toLowerCase() !== contentRange)
    return reject('远端音频 Content-Range 不符，预期 ' + contentRange)
  return readBytes(response, size)
}

export async function download(track, url, fetcher = globalThis.fetch) {
  const data = await getAudio(url, fetcher, track.bytes)
  verifyRecording(track, data)
  return data
}

export async function checkRemote(track, url, { full = false, fetcher = globalThis.fetch } = {}) {
  const total = track.bytes
  const size = Math.min(1024, total)
  const start = await getAudio(url, fetcher, size, 'bytes=0-' + (size - 1), `bytes 0-${size - 1}/${total}`)
  if (start.toString('latin1', 4, 8) !== 'ftyp') throw Error('远端 M4A 文件头无效')
  // A suffix range is needed when the M4A metadata is at the end of the recording.
  await getAudio(url, fetcher, size, 'bytes=-' + size, `bytes ${total - size}-${total - 1}/${total}`)
  if (full) await download(track, url, fetcher)
}
