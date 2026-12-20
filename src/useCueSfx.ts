import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { clamp, cueSfx as cfg, loadPref, pref } from './catalog'
import { audio, dragging, fullPlayer, hits, playing, rate, seekRevision } from './player'
import { cueSettings } from './cueSettings'
import { loadChants, chantBuffer, type Chant } from './chant'

const def = cfg.defaults
const vocalSet = new Set(cfg.vocalKinds)
const stored = loadPref('sfxMode', def.mode)
export const mode = ref(['off', 'hands', 'all'].includes(stored) ? stored : def.mode)
function setting(key: string, fallback: number, min: number, max: number) {
  const n = Number(loadPref(key, String(fallback)))
  return ref(clamp(Number.isFinite(n) ? n : fallback, min, max))
}
export const vol = setting('sfxVolume', def.volume, 0, 1)
export const sfxOffset = setting('sfxOffset', def.offsetMs, ...cfg.offsetRangeMs)
export function bumpLead(direction: number) {
  sfxOffset.value = clamp(sfxOffset.value + direction * cfg.offsetStepMs, ...cfg.offsetRangeMs)
}
let ctx: AudioContext | null = null,
  out: DynamicsCompressorNode,
  noise: AudioBuffer
const active = new Set<AudioScheduledSourceNode>()
export function audible(kind: string) {
  const item = cueSettings[kind]
  return item.visible && item.sound === true && vol.value > 0 && mode.value !== 'off' &&
    (mode.value === 'all' || !vocalSet.has(kind))
}
const ensure = () => {
  const AC =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AC) return null
  if (!ctx) {
    try {
      ctx = new AC({ latencyHint: 'interactive' })
    } catch {
      ctx = new AC()
    }
    const comp = ctx.createDynamicsCompressor(),
      cc = cfg.compressor
    comp.threshold.value = cc.threshold ?? -10
    comp.knee.value = cc.knee ?? 12
    comp.ratio.value = cc.ratio ?? 6
    comp.attack.value = cc.attack ?? 0.002
    comp.release.value = cc.release ?? 0.08
    comp.connect(ctx.destination)
    out = comp
    const len = Math.floor(ctx.sampleRate * 0.14)
    noise = ctx.createBuffer(1, len, ctx.sampleRate)
    const ch = noise.getChannelData(0)
    for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.6)
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  return ctx
}
const getLead = (c: AudioContext | null) => {
  const autoLat =
    (c && Number.isFinite(c.outputLatency) ? c.outputLatency : 0) +
    (c && Number.isFinite(c.baseLatency) ? c.baseLatency : 0)
  return autoLat + sfxOffset.value / 1000
}
const unlock = () => {
  if (!fullPlayer.value || ctx?.state === 'running') return
  const c = ensure()
  if (!c) return
  try {
    const b = c.createBuffer(1, 1, c.sampleRate),
      s = c.createBufferSource()
    s.buffer = b
    s.connect(c.destination)
    s.start(0)
  } catch {}
  if (c.state === 'suspended') c.resume().catch(() => {})
}
const trackNode = (n: AudioScheduledSourceNode) => {
  active.add(n)
  n.onended = () => active.delete(n)
}
const stop = () => {
  for (const n of active) {
    try {
      n.stop()
    } catch {}
  }
  active.clear()
}
const tone = (
  c: AudioContext,
  t: number,
  f1: number,
  f2: number,
  d: number,
  g: number,
  tp: OscillatorType = 'triangle',
  attack = 0.003,
) => {
  const o = c.createOscillator(),
    gn = c.createGain()
  o.type = tp
  o.frequency.setValueAtTime(f1, t)
  if (f2 !== f1) o.frequency.exponentialRampToValueAtTime(f2, t + d)
  gn.gain.setValueAtTime(1e-4, t)
  gn.gain.linearRampToValueAtTime(g, t + attack)
  gn.gain.exponentialRampToValueAtTime(1e-4, t + d)
  o.connect(gn)
  gn.connect(out)
  trackNode(o)
  o.start(t)
  o.stop(t + d + 0.015)
}
const hitNoise = (c: AudioContext, t: number, f: number, q: number, d: number, g: number) => {
  const n = c.createBufferSource(),
    flt = c.createBiquadFilter(),
    gn = c.createGain()
  n.buffer = noise
  flt.type = 'bandpass'
  flt.frequency.setValueAtTime(f, t)
  flt.Q.setValueAtTime(q, t)
  gn.gain.setValueAtTime(1e-4, t)
  gn.gain.linearRampToValueAtTime(g, t + 0.002)
  gn.gain.exponentialRampToValueAtTime(1e-4, t + d)
  n.connect(flt)
  flt.connect(gn)
  gn.connect(out)
  trackNode(n)
  n.start(t)
  n.stop(t + d + 0.015)
}
function chant(c: AudioContext, word: Chant, t: number, span: number) {
  const sample = chantBuffer(word)
  if (!sample) return
  const source = c.createBufferSource()
  const gain = c.createGain()
  source.buffer = sample
  const held = word === 'wu'
  // Keep the recorded pitch near its natural range, even at practice speeds.
  // Fade out before the next accent instead of squeezing the whole sample in.
  const speed = held ? clamp(sample.duration / span, 0.94, 1.03) : 0.96
  source.playbackRate.value = speed
  const length = Math.min(span, sample.duration / speed)
  const level = vol.value * (held ? 0.105 : 0.34)
  const filter = c.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = held ? 1150 : 1900
  filter.Q.value = -3
  gain.gain.setValueAtTime(0, t)
  gain.gain.linearRampToValueAtTime(level, t + Math.min(length * 0.35, held ? 0.24 : 0.014))
  gain.gain.setValueAtTime(level, t + length * (held ? 0.55 : 0.68))
  gain.gain.linearRampToValueAtTime(0, t + length)
  source.connect(filter).connect(gain).connect(out)
  trackNode(source)
  source.start(t)
  source.stop(t + length)
}

function play(k: string, index: number, when: number, span: number) {
  const c = ctx
  if (!c || !audible(k)) return
  const baseT = Math.max(c.currentTime, when)
  if (k === 'ppph') {
    if (index % 4 === 0) chant(c, 'wu', baseT, span)
    if (index % 4 === 3) chant(c, 'hai', baseT, span)
    return
  }
  if (k === 'jump') return chant(c, 'hai', baseT, span)
  for (const l of cfg.voices[k === 'fast' ? 'tap' : k] ?? []) {
    const t = baseT + (l.delay || 0), g = vol.value * l.gain
    if (l.type === 'noise') hitNoise(c, t, l.freq ?? 1600, l.q ?? 1, l.dur, g)
    else {
      const reverse = k === 'wave' && index % 2 === 1
      tone(c, t, reverse ? l.f2 : l.f1, reverse ? l.f1 : l.f2, l.dur, g, l.wave, l.attack)
    }
  }
}

export async function testSfx(kind: string) {
  if (!audible(kind)) return
  const c = ensure()
  if (!c) return
  stop()
  if (['ppph', 'jump'].includes(kind)) await loadChants()
  if (!fullPlayer.value || !audible(kind)) return
  const start = c.currentTime + 0.025
  const demo: Record<string, number[]> = {
    ppph: [0, 0.8, 1, 1.2],
    clap: [0, 0.14, 0.56],
    wave: [0, 0.44],
    fast: [0, 0.24, 0.48],
    tap: [0, 0.48],
    hit: [0, 0.56],
  }
  const times = demo[kind] ?? [0]
  times.forEach((t, i) => {
    const next = times[kind === 'ppph' && !i ? 3 : i + 1]
    play(kind, i, start + t, next === undefined ? 0.4 : next - t)
  })
}

export function useCueSfx() {
  let frame = 0,
    idx = 0,
    lastT = 0
  function reset() {
    stop()
    lastT = audio.currentTime
    const target = lastT + Math.max(0, getLead(ctx) * audio.playbackRate) - 0.015
    const next = hits.value.findIndex((ev) => ev.t >= target)
    idx = next < 0 ? hits.value.length : next
  }
  function loop() {
    if (audio.paused) return
    const c = ctx,
      now = audio.currentTime
    if (!audio.seeking && c?.state === 'running') {
      if (Math.abs(now - lastT) > 0.15) reset()
      lastT = now
      const speed = audio.playbackRate,
        eff = now + getLead(c) * speed,
        events = hits.value
      while (idx < events.length && events[idx].t < eff - 0.05) idx++
      while (idx < events.length && events[idx].t <= eff + cfg.lookaheadSec * speed) {
        const ev = events[idx++]
        play(ev.kind, ev.index, c.currentTime + Math.max(0, (ev.t - eff) / speed), ev.span / speed)
      }
    }
    frame = requestAnimationFrame(loop)
  }
  watch(fullPlayer, open => {
    if (open) void loadChants()
  }, { immediate: true })
  watch(mode, (v) => pref('sfxMode', v))
  watch(vol, (v) => pref('sfxVolume', v))
  watch(sfxOffset, (v) => pref('sfxOffset', v))
  watch([fullPlayer, playing, hits, cueSettings, mode, rate, dragging, sfxOffset, seekRevision, vol], () => {
    cancelAnimationFrame(frame)
    stop()
    if (!fullPlayer.value || !playing.value || dragging.value || mode.value === 'off' || !vol.value) return
    ensure()
    reset()
    loop()
  })
  const unlockEvents = ['pointerdown', 'touchstart', 'keydown']
  onMounted(() => {
    for (const event of unlockEvents)
      document.addEventListener(event, unlock, { passive: true, capture: true })
    audio.addEventListener('seeked', reset)
  })
  onBeforeUnmount(() => {
    for (const event of unlockEvents) document.removeEventListener(event, unlock, true)
    audio.removeEventListener('seeked', reset)
    cancelAnimationFrame(frame)
    stop()
    ctx?.close()
    ctx = null
  })
}
