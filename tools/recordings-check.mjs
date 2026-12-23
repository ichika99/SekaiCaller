import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mediaSource, playbackSource, recordingInfo, recordingKey, validateTrack, verifyRecording } from './recordings.mjs'

const song = { id: 'pjsk-7', gameId: 7, title: 'ありがとう / #1?' }
const track = {
  id: song.id, file: 'pjsk-7_ありがとう ／ ＃1？.m4a', bytes: 123,
  sha256: 'fa'.repeat(32), duration: 10.3,
}

test('谱面始终使用同域路径，开发工具默认走 Pages，也可指定远端根地址', () => {
  const env = { R2_PUBLIC_URL: 'https://media.example/' }
  const key = 'audio/' + track.sha256 + '/' + track.file
  const source = mediaSource(track, env)
  assert.equal(recordingKey(track), key)
  assert.equal(source, 'https://media.example/audio/' + track.sha256 + '/' + encodeURIComponent(track.file))
  assert.equal(decodeURIComponent(new URL(source).pathname), '/' + key)
  assert.equal(playbackSource(track), new URL(source).pathname)
  assert.equal(mediaSource(track, {}), 'https://sekaicaller.pages.dev' + playbackSource(track))
  assert.notEqual(mediaSource({ ...track, sha256: 'a'.repeat(64) }, env), source)
})

test('拒绝非 HTTPS、带凭证或参数的媒体地址，禁止 R2 根地址包含路径', () => {
  for (const url of [
    'http://example.com', 'https://id:password@example.com', 'https://example.com?secret',
    'https://example.com/#secret', 'invalid',
  ]) {
    assert.throws(() => mediaSource(track, { R2_PUBLIC_URL: url }), /R2_PUBLIC_URL/)
  }
  assert.throws(() => mediaSource(track, { R2_PUBLIC_URL: 'https://example.com/audio' }), /R2_PUBLIC_URL/)
})

test('清单仅接受曲库原题对应的文件名、编号及有效的录音元数据', () => {
  assert.equal(validateTrack(track, song), track)
  assert.throws(() => validateTrack(track, undefined))
  assert.throws(() => validateTrack(track, { ...song, gameId: 8 }))
  for (const change of [
    { id: 'pjsk-8' }, { file: '../sample.m4a' }, { file: 'pjsk-7_wrong.m4a' },
    { sha256: '0' }, { bytes: 1.5 }, { bytes: 0 }, { bytes: 33554433 }, { duration: Infinity },
  ]) assert.throws(() => validateTrack({ ...track, ...change }, song))
})

function box(type, contents) {
  const header = Buffer.alloc(8)
  header.writeUInt32BE(contents.length + 8)
  header.write(type, 4)
  return Buffer.concat([header, contents])
}

function sample(version, scale = 48000) {
  const mvhd = Buffer.alloc(version ? 32 : 20)
  mvhd[0] = version
  mvhd.writeUInt32BE(scale, version ? 20 : 12)
  if (version) mvhd.writeBigUInt64BE(123456n, 24)
  else mvhd.writeUInt32BE(123456, 16)
  return Buffer.concat([
    box('ftyp', Buffer.from('M4A     ')), box('mdat', Buffer.from('data')), box('moov', box('mvhd', mvhd)),
  ])
}

test('按 mvhd 版本读取并舍入时长，校验大小、摘要、时长三项', () => {
  for (const version of [0, 1]) {
    const audio = sample(version)
    const info = { duration: 2.572, bytes: audio.length, sha256: createHash('sha256').update(audio).digest('hex') }
    assert.deepEqual(recordingInfo(audio), info)
    const recording = { ...track, ...info }
    assert.deepEqual(verifyRecording(recording, audio), info)
    assert.throws(() => verifyRecording({ ...recording, bytes: 9 }, audio), /大小/)
    assert.throws(() => verifyRecording({ ...recording, duration: 1 }, audio), /时长/)
    assert.throws(() => verifyRecording({ ...recording, sha256: track.sha256 }, audio), /校验失败/)
  }
  assert.throws(() => recordingInfo(Buffer.from('not audio')), /文件头/)
  const noAudio = sample(0)
  noAudio.write('free', noAudio.indexOf('mdat'))
  assert.throws(() => recordingInfo(noAudio), /mdat/)
  assert.throws(() => recordingInfo(sample(0).subarray(0, -1)), /容器长度/)
  assert.throws(() => recordingInfo(sample(0, 0)), /时长/)
  assert.throws(() => recordingInfo(sample(2)), /mvhd/)
})
