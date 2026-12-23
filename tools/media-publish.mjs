import { readFileSync } from 'node:fs'
import { DEFAULT_MEDIA_ORIGIN, verifyRecording } from './recordings.mjs'
import { readBytes } from './media-http.mjs'

// A missing or damaged Actions cache costs a full read, never a skipped check.
export function verifiedTracks(path) {
  try {
    const tracks = JSON.parse(readFileSync(path, 'utf8'))
    const byId = new Map(tracks.map(track => [track.id, track]))
    if (byId.size === tracks.length) return byId
  } catch {
    // The first publication has no baseline.
  }
  return new Map()
}

// Keep the authenticated API on a separate origin. Never forward credentials to the CDN.
export function mediaApi(env, role, fetcher = globalThis.fetch) {
  const name = role === 'push' ? 'R2_UPLOAD_TOKEN' : 'R2_PUBLISH_TOKEN'
  const token = env[name]
  const origin = env.R2_WORKER_URL?.trim()
  if (!origin || !/^https:\/\/[^\\/?#@\s]+\/?$/i.test(origin) || !URL.canParse(origin))
    throw Error('请将 R2_WORKER_URL 设置为独立的 Worker HTTPS 根地址')
  const root = new URL(origin).origin
  if (root === DEFAULT_MEDIA_ORIGIN || (env.R2_PUBLIC_URL?.trim() && root === new URL(env.R2_PUBLIC_URL).origin))
    throw Error('上传接口和公开音频域名必须分开')
  if (!token || !/^[A-Za-z0-9_-]{32,128}$/.test(token)) throw Error('缺少或无效的 ' + name)

  async function request(method, path, body) {
    const headers = { authorization: 'Bearer ' + token }
    if (body) headers['content-type'] = 'audio/mp4'
    return fetcher(root + path, {
      method, headers, body, redirect: 'error', signal: AbortSignal.timeout(90000),
    })
  }

  async function put(path, audio) {
    const res = await request('PUT', path, audio)
    await res.body?.cancel()
    if (res.status === 412) return false // Concurrent writer or a retry after a lost response.
    if (res.status !== 201) throw Error('上传失败 HTTP ' + res.status)
    return true
  }

  if (role === 'push') return {
    stage: (track, audio) => put('/inbox/' + track.sha256, audio),
  }

  async function present(track, path) {
    const { status, headers } = await request('HEAD', path)
    if (status === 404) return false
    if (status !== 200) throw Error('查询正式对象失败 HTTP ' + status)
    if (headers.get('x-audio-sha256') !== track.sha256 ||
        Number(headers.get('x-audio-bytes') ?? headers.get('content-length')) !== track.bytes ||
        headers.get('content-type') !== 'audio/mp4') {
      throw Error('正式对象的摘要、大小或类型不符，拒绝覆盖')
    }
    return true
  }

  async function staged(track) {
    const res = await request('GET', '/inbox/' + track.sha256)
    if (res.status !== 200) {
      await res.body?.cancel()
      throw Error('本地缺少音频，读取暂存区失败 HTTP ' + res.status)
    }
    return readBytes(res, track.bytes)
  }

  return {
    async publish(track, url, localAudio) {
      const path = new URL(url).pathname
      if (await present(track, path)) return false
      const audio = localAudio ?? await staged(track)
      if (!localAudio) verifyRecording(track, audio)
      await put(path, audio)
      if (!await present(track, path)) throw Error('上传后未找到正式对象')
      return true
    },
  }
}
