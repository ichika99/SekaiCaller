<script setup lang="ts">
import { ref } from 'vue'
import Waveform from './Waveform.vue'
import { clamp, clock, roundTime } from './useAudio'

const props = defineProps<{ peaks?: Float32Array; duration: number; start: number; span: number; color: string }>()
const emit = defineEmits<{ seek: [time: number]; scrub: [active: boolean] }>()
const hover = ref<{ time: number; left: string }>()
function preview(event: PointerEvent) {
  const el = event.currentTarget as HTMLElement
  const rect = el.getBoundingClientRect()
  const ratio = clamp((event.clientX - rect.left) / rect.width, 0, 1)
  const time = roundTime(props.start + ratio * props.span)
  hover.value = { time, left: ratio * 100 + '%' }
  if (el.hasPointerCapture(event.pointerId)) emit('seek', time)
}
function begin(event: PointerEvent) {
  if (event.button !== 0 || !event.isPrimary) return
  const el = event.currentTarget as HTMLElement
  el.setPointerCapture(event.pointerId)
  emit('scrub', true)
  preview(event)
}
</script>

<template>
  <div class="seek-wave" @pointerdown="begin" @pointermove="preview"
    @lostpointercapture="emit('scrub', false)" @pointerleave="hover = undefined">
    <Waveform v-bind="props" />
    <slot />
    <template v-if="hover">
      <span class="cursor" :style="{ left: hover.left }"></span>
      <time :style="{ left: 'clamp(43px, ' + hover.left + ', 100% - 43px)' }">{{ clock(hover.time) }}</time>
    </template>
  </div>
</template>

<style scoped>
.seek-wave { position: relative; cursor: crosshair; user-select: none; touch-action: none; }
.cursor, time { position: absolute; z-index: 6; top: 0; pointer-events: none; }
.cursor { height: 100%; border-left: 1px solid #d7e7ffba; }
time { transform: translateX(-50%); border-radius: 4px; color: #152034; background: #d5e3ff; font-size: 11px; font-variant-numeric: tabular-nums; font-weight: 700; padding: 1px 5px; }
</style>
