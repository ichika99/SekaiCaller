<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = defineProps<{ peaks?: Float32Array; duration: number; start: number; span: number; color: string }>()
const canvas = ref<HTMLCanvasElement>()
let observer: ResizeObserver
let frame = 0
function paint() {
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(() => {
    const el = canvas.value
    const ctx = el?.getContext('2d')
    if (!el || !ctx) return
    const scale = Math.min(devicePixelRatio || 1, 2)
    const width = el.clientWidth, height = el.clientHeight
    el.width = Math.round(width * scale)
    el.height = Math.round(height * scale)
    ctx.scale(scale, scale)
    ctx.fillStyle = props.color
    ctx.globalAlpha = 0.4
    ctx.fillRect(0, Math.floor(height / 2), width, 1)
    const peaks = props.peaks
    if (peaks && props.duration > 0) {
      const buckets = peaks.length / 3
      for (let x = 0; x < width; x++) {
        const t = props.start + (x / width) * props.span
        const a = Math.floor(t / props.duration * buckets)
        const b = Math.min(buckets, Math.ceil((t + props.span / width) / props.duration * buckets))
        if (a >= b) continue
        let low = 0, high = 0, energy = 0
        for (let i = a; i < b; i++) {
          low = Math.min(low, peaks[i * 3])
          high = Math.max(high, peaks[i * 3 + 1])
          energy += peaks[i * 3 + 2]
        }
        ctx.globalAlpha = 0.32
        ctx.fillRect(x, height * (0.5 - high * 0.47), 1, height * (high - low) * 0.47)
        const rms = Math.sqrt(energy / (b - a))
        ctx.globalAlpha = 0.95
        ctx.fillRect(x, height * (0.5 - rms * 0.47), 1, height * rms * 0.94)
      }
    }
  })
}
watch(() => [props.peaks, props.duration, props.start, props.span, props.color], paint)
onMounted(() => {
  observer = new ResizeObserver(paint)
  observer.observe(canvas.value!)
  paint()
})
onBeforeUnmount(() => {
  observer.disconnect()
  cancelAnimationFrame(frame)
})
</script>

<template><canvas ref="canvas" aria-hidden="true"></canvas></template>
