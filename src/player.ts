import { computed, ref, shallowRef } from 'vue'
import { clamp, getData, loadPref, pref, site, songsById } from './catalog'
import { cueSettings } from './cueSettings'
import { cuePoints } from './editor/sheet-rules.mjs'
import type { Song, Track } from './types'

// One media element survives navigation. Its clock drives lyrics, sound and timeline.
export const audio = document.querySelector<HTMLAudioElement>('#audio')!
export const song = shallowRef(songsById.get(site.defaultTrack)!)
export const track = shallowRef<Track>()
export const sheet = computed(() => {
  const data = track.value?.reviewed ?? track.value?.draft
  if (data) return { sections: data.sections, cues: data.cues.filter(c => cueSettings[c.kind].visible) }
})
export const playing = ref(false),
  failed = ref(false),
  toast = ref('')
export const keepPlaying = ref(loadPref('keepPlaying', '1') !== '0')
export const position = ref(0),
  duration = ref(0),
  seekRevision = ref(0)
export const rate = ref(1),
  muted = ref(false),
  volume = ref(100)
export const dragging = ref(false),
  fullPlayer = ref(false)
export const lastSongLink = ref('#song')
const atIndex = (items: { at: number }[], t: number) =>
  Math.max(
    0,
    items.findLastIndex((it) => it.at <= t),
  )
export const section = computed(() => atIndex(sheet.value?.sections ?? [], position.value))
export const current = computed(() => atIndex(track.value?.lines ?? [], position.value))
let pending: number | null = null
let frame = 0,
  flash = 0
const cache = new Map<string, Track>()

export async function loadTrack(id: string) {
  if (!cache.has(id)) cache.set(id, await getData<Track>(id))
  return cache.get(id)!
}
export function activate(s: Song, data: Track) {
  lastSongLink.value = location.hash
  if (data === track.value) return
  const resume = !audio.paused
  audio.pause()
  pending = null
  failed.value = false
  song.value = s
  track.value = data
  position.value = 0
  duration.value = data.duration
  audio.src = data.source
  audio.playbackRate = rate.value
  if (resume) void play()
}
function tick() {
  position.value = pending ?? audio.currentTime
  if (!audio.paused) frame = requestAnimationFrame(tick)
}
function syncVolume() {
  volume.value = Math.round(audio.volume * 100)
  muted.value = audio.muted || !audio.volume
  if (audio.volume) pref('lastVolume', audio.volume)
}
audio.volume = clamp(Number(loadPref('volume', '1')) || 0, 0, 1)
syncVolume()
audio.onvolumechange = syncVolume
audio.onloadedmetadata = () => {
  if (Number.isFinite(audio.duration)) duration.value = audio.duration
  if (pending !== null) {
    audio.currentTime = pending
    pending = null
  }
  position.value = audio.currentTime
}
audio.onplay = () => {
  playing.value = true
  cancelAnimationFrame(frame)
  tick()
}
audio.onpause = () => {
  playing.value = false
  cancelAnimationFrame(frame)
  position.value = pending ?? audio.currentTime
}
audio.onseeked = () => (position.value = pending ?? audio.currentTime)
audio.onerror = () => {
  failed.value = true
  playing.value = false
}
export function seek(t: number) {
  t = clamp(t, 0, duration.value)
  if (audio.readyState >= 1) audio.currentTime = t
  else pending = t
  position.value = t
  seekRevision.value++
}
export function gotoSection(i: number) {
  if (!sheet.value) return
  const target = clamp(i, 0, sheet.value.sections.length - 1)
  seek(target === 0 ? 0 : sheet.value.sections[target].at)
}
async function play() {
  try {
    await audio.play()
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return
    toast.value = 'failed'
    clearTimeout(flash)
    flash = window.setTimeout(() => (toast.value = ''), 2000)
  }
}
export function toggle() {
  if (audio.paused) void play()
  else audio.pause()
}
export function changeVolume(n: number) {
  audio.volume = n / 100
  audio.muted = false
  pref('volume', audio.volume)
  syncVolume()
}
export function toggleMute() {
  if (!audio.volume) {
    audio.volume = Number(loadPref('lastVolume', '.65')) || 0.65
    audio.muted = false
    pref('volume', audio.volume)
  } else audio.muted = !audio.muted
  syncVolume()
}
export function changeRate(n: number) {
  rate.value = n
  audio.playbackRate = n
}
export function toggleKeep() {
  keepPlaying.value = !keepPlaying.value
  pref('keepPlaying', Number(keepPlaying.value))
}
export const hits = computed(() =>
  (sheet.value?.cues ?? [])
    .flatMap((c) =>
      cuePoints(c).map((t, i, times) => ({
        t, kind: c.kind, index: i,
        spacing: Math.min(t - (times[i - 1] ?? -Infinity), (times[i + 1] ?? Infinity) - t),
        span: (times[i + (c.kind === 'ppph' && i % 4 === 0 ? 3 : 1)] ?? c.end) - t,
      })),
    )
    .sort((a, b) => a.t - b.t),
)
