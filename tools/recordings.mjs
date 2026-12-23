import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { closeSync, linkSync, lstatSync, openSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { assetStem } from './asset-name.mjs'

export const DEFAULT_MEDIA_ORIGIN = 'https://sekaicaller.pages.dev'

export function validateTrack(track, song) {
  const { id, file, bytes, duration, sha256 } = track
  assert(song && song.id === id, '曲库缺少 ' + id)
  assert(Number.isSafeInteger(song.gameId) && id === 'pjsk-' + song.gameId, id + ' 游戏 ID 无效')
  assert.equal(file, assetStem(song) + '.m4a', id + ' 全曲名称不匹配')
  assert(Number.isSafeInteger(bytes) && bytes > 0 && bytes <= 32 * 1024 * 1024, id + ' 音频字节数无效或超过 32 MiB')
  assert(Number.isFinite(duration) && duration > 0, id + ' 音轨时长无效')
  assert(typeof sha256 === 'string' && /^[a-f0-9]{64}$/.test(sha256), id + ' 音频摘要无效')
  return track
}

// Storage APIs expect a raw key. Escape each component exactly once for the public URL.
export function recordingKey(track) {
  return 'audio/' + track.sha256 + '/' + track.file
}

// Keep every generated score portable across production and preview domains.
export function playbackSource(track) {
  return '/' + recordingKey(track).split('/').map(encodeURIComponent).join('/')
}

// Only local tools need an absolute origin. No bucket credentials are required.
export function mediaSource(track, env = process.env) {
  const origin = env.R2_PUBLIC_URL?.trim() || DEFAULT_MEDIA_ORIGIN
  assert(/^https:\/\/[^\\/?#@\s]+\/?$/i.test(origin) && URL.canParse(origin),
    'R2_PUBLIC_URL 必须是无路径、凭证和参数的 HTTPS 根地址')
  return new URL(origin).origin + playbackSource(track)
}

// Read the movie presentation duration, including edit lists, from the M4A header.
function box(data, type) {
  for (let i = 0; i + 8 <= data.length;) {
    const size = data.readUInt32BE(i) || data.length - i
    const header = size === 1 ? 16 : 8
    assert(i + header <= data.length, 'M4A 容器头部不完整')
    const length = size === 1 ? Number(data.readBigUInt64BE(i + 8)) : size
    assert(length >= header && i + length <= data.length, 'M4A 容器长度异常')
    if (data.toString('latin1', i + 4, i + 8) === type) return data.subarray(i + header, i + length)
    i += length
  }
  throw Error('M4A 缺少 ' + type)
}

export function recordingInfo(audio) {
  assert(audio.toString('latin1', 4, 8) === 'ftyp', 'M4A 文件头无效')
  assert(box(audio, 'mdat').length > 0, 'M4A 音频数据为空')
  const mvhd = box(box(audio, 'moov'), 'mvhd')
  const version = mvhd[0]
  assert((version === 0 || version === 1) && mvhd.length >= (version ? 32 : 20), 'M4A mvhd 无效')
  const ticks = version ? Number(mvhd.readBigUInt64BE(24)) : mvhd.readUInt32BE(16)
  const duration = Math.round(ticks / mvhd.readUInt32BE(version ? 20 : 12) * 1000) / 1000
  assert(Number.isFinite(duration) && duration > 0, 'M4A 时长无效')
  return { bytes: audio.length, sha256: createHash('sha256').update(audio).digest('hex'), duration }
}

export function verifyRecording(track, audio) {
  assert.equal(audio.length, track.bytes, track.id + ' 音频大小有误')
  const info = recordingInfo(audio)
  assert.equal(info.sha256, track.sha256, track.id + ' 音频校验失败')
  assert.equal(info.duration, track.duration, track.id + ' 音轨时长不符')
  return info
}

// Both the editor and assets:pull install only verified downloads. A hard link
// makes the complete file visible at once and never replaces a concurrent edit.
export function installRecording(path, audio) {
  if (!lstatSync(dirname(path)).isDirectory()) throw Error('assets 必须是本地目录')
  const tmp = path + '.' + randomUUID() + '.tmp'
  const fd = openSync(tmp, 'wx')
  try {
    try {
      writeFileSync(fd, audio)
    } finally {
      closeSync(fd)
    }
    linkSync(tmp, path)
  } finally {
    unlinkSync(tmp)
  }
}
