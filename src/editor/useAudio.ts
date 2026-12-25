import { onBeforeUnmount, onMounted, ref, shallowRef, watch, type ComputedRef, type Ref } from 'vue'
import words from '../../source/locales/editor/zh-CN.json'

export type Loop = { a: number | null; b: number | null; enabled: boolean }
export type Click = { at: number; voice: boolean; accent: boolean }
export const roundTime = (n: number) => Math.round(n * 1000) / 1000
export const clamp = (n: number, a: number, b: number) => Math.min(Math.max(n, a), b)
export function clock(t: number, digits = 3) {
  const ms = Math.round(Math.max(t, 0) * 1000)
  const prefix = `${Math.floor(ms / 60000).toString().padStart(2, '0')}:${Math.floor(ms / 1000 % 60).toString().padStart(2, '0')}`
  return digits ? prefix + '.' + String(ms % 1000).padStart(3, '0').slice(0, digits) : prefix
}

export function useAudio(duration: Ref<number>, loop: Ref<Loop>, points: ComputedRef<Click[]>) {
  const audio = new Audio()
  audio.preload = 'auto'
  audio.hidden = true
  audio.dataset.editorAudio = ''
  const position = ref(0), playing = ref(false), rate = ref(1), volume = ref(0.85), clicks = ref(false)
  const audioError = ref(''), waveError = ref(false), peaks = shallowRef<Float32Array>()
  let frame = 0, pending: number | null = null, waveJob: AbortController | undefined
  let ctx: AudioContext | undefined, nextClick = 0, last = 0
  const scheduled = new Set<OscillatorNode>()
  const clearClicks = () => {
    for (const node of scheduled) {
      try { node.stop() } catch { /* already finished */ }
    }
    scheduled.clear()
  }
  function reset(at = audio.currentTime) {
    clearClicks()
    last = at
    nextClick = points.value.findIndex(p => p.at >= at - 0.012)
    if (nextClick < 0) nextClick = points.value.length
  }
  function arm() {
    if (!clicks.value || !window.AudioContext) return
    ctx ??= new AudioContext({ latencyHint: 'interactive' })
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
  }
  function tick() {
    if (audio.paused) return
    let t = audio.currentTime
    const { a, b, enabled } = loop.value
    if (enabled && a !== null && b !== null && t >= b && !audio.seeking) {
      seek(a)
      t = a
    }
    position.value = pending ?? t
    if (clicks.value && ctx?.state === 'running' && !audio.seeking) {
      if (t < last - 0.02 || t > last + 0.15) reset(t)
      const latency = (ctx.outputLatency || 0) + (ctx.baseLatency || 0)
      const lead = Math.min(0.1, latency)
      const list = points.value
      while (nextClick < list.length && list[nextClick].at < t - 0.04) nextClick++
      while (nextClick < list.length && list[nextClick].at <= t + (0.045 + lead) * rate.value) {
        const { at, voice, accent } = list[nextClick++]
        if (enabled && b !== null && at >= b) break
        const when = ctx.currentTime + Math.max(0, (at - t) / rate.value - lead)
        const node = ctx.createOscillator(), gain = ctx.createGain()
        node.type = voice ? 'sine' : 'triangle'
        node.frequency.value = voice ? 840 : accent ? 1250 : 480
        gain.gain.setValueAtTime(0.0001, when)
        gain.gain.linearRampToValueAtTime(voice ? 0.19 : 0.24, when + 0.004)
        gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.065)
        node.connect(gain)
        gain.connect(ctx.destination)
        node.start(when)
        node.stop(when + 0.07)
        scheduled.add(node)
        node.onended = () => { scheduled.delete(node); node.disconnect(); gain.disconnect() }
      }
    }
    last = t
    frame = requestAnimationFrame(tick)
  }
  function seek(time: number) {
    const t = clamp(roundTime(time), 0, duration.value)
    position.value = t
    if (audio.readyState >= 1) audio.currentTime = t
    else pending = t
    reset(t)
  }
  async function play() {
    const { a, b, enabled } = loop.value
    if (enabled && a !== null && b !== null && (position.value < a || position.value >= b)) seek(a)
    arm()
    try { await audio.play() }
    catch (e) { if (!(e instanceof DOMException && e.name === 'AbortError')) audioError.value ||= words.audioError }
  }
  const toggle = () => { if (audio.paused) void play(); else audio.pause() }
  function toggleClicks() {
    clicks.value = !clicks.value
    if (clicks.value) arm()
  }
  async function load(src: string) {
    waveJob?.abort()
    const job = new AbortController()
    waveJob = job
    audio.pause()
    playing.value = false
    audioError.value = ''
    waveError.value = false
    peaks.value = undefined
    position.value = 0
    pending = null
    audio.src = src
    audio.volume = volume.value
    audio.playbackRate = rate.value
    try {
      const response = await fetch(src, { signal: job.signal })
      if (!response.ok) {
        const result = await response.json().catch(() => null)
        if (!job.signal.aborted) audioError.value = result?.error || words.audioError
        return
      }
      const data = await response.arrayBuffer()
      if (job.signal.aborted) return
      const decoded = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(data)
      if (job.signal.aborted) return
      const buckets = Math.ceil(decoded.duration * 200)
      // 每 5 ms 留下峰值和均方，缩放时仍能分清瞬态与持续响度。
      const result = new Float32Array(buckets * 3)
      const samples = decoded.getChannelData(0)
      const other = decoded.numberOfChannels > 1 ? decoded.getChannelData(1) : samples
      const size = samples.length / buckets
      for (let i = 0; i < buckets; i++) {
        let low = 0, high = 0, energy = 0
        const begin = Math.floor(i * size), end = Math.floor((i + 1) * size)
        for (let j = begin; j < end; j++) {
          const left = samples[j], right = other[j]
          low = Math.min(low, left, right)
          high = Math.max(high, left, right)
          energy += left * left + right * right
        }
        result[i * 3] = low
        result[i * 3 + 1] = high
        result[i * 3 + 2] = energy / (2 * (end - begin))
      }
      peaks.value = result
    } catch { if (!job.signal.aborted) waveError.value = true }
  }
  audio.onloadedmetadata = () => {
    if (pending !== null) {
      const t = pending
      pending = null
      seek(t)
    }
  }
  audio.onplay = () => {
    audioError.value = ''
    playing.value = true
    cancelAnimationFrame(frame)
    reset()
    tick()
  }
  audio.onpause = () => {
    playing.value = false
    cancelAnimationFrame(frame)
    clearClicks()
  }
  audio.onseeked = () => { position.value = audio.currentTime; reset() }
  audio.onended = () => {
    if (loop.value.enabled && loop.value.a !== null) {
      seek(loop.value.a)
      void play()
    } else position.value = duration.value
  }
  audio.onerror = () => { audioError.value ||= words.audioError; playing.value = false }
  watch(rate, value => { audio.playbackRate = value; reset() })
  watch(volume, value => { audio.volume = value })
  watch([points, clicks, loop], () => reset())
  onMounted(() => document.body.append(audio))
  onBeforeUnmount(() => {
    waveJob?.abort()
    audio.pause()
    audio.removeAttribute('src')
    audio.load()
    audio.remove()
    cancelAnimationFrame(frame)
    clearClicks()
    void ctx?.close()
  })
  return { position, playing, rate, volume, clicks, audioError, waveError, peaks, seek, play, toggle, toggleClicks, load }
}
