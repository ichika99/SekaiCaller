<script setup lang="ts">
import { ref } from 'vue'
import Waveform from './Waveform.vue'
import { clamp, clock, roundTime } from './useAudio'

const props = defineProps<{
  peaks?: Float32Array; duration: number; start: number; span: number; color: string
  viewportStart?: number; viewportSpan?: number
}>()
const emit = defineEmits<{ seek: [time: number]; pan: [start: number]; scrub: [active: boolean] }>()
const hover = ref<{ time: number; left: string }>()
const drag = ref<{ pointer: number; offset: number }>()
function track(event: PointerEvent) {
  if (!event.isPrimary || (drag.value && drag.value.pointer !== event.pointerId)) return
  const el = event.currentTarget as HTMLElement
  const rect = el.getBoundingClientRect()
  const ratio = clamp((event.clientX - rect.left) / rect.width, 0, 1)
  const time = roundTime(props.start + ratio * props.span)
  hover.value = { time, left: ratio * 100 + '%' }
  const { viewportStart = 0, viewportSpan } = props
  if (event.type === 'pointerdown') {
    if (event.button !== 0 || drag.value) return
    el.setPointerCapture(event.pointerId)
    let offset = 0
    if (viewportSpan !== undefined) {
      // 抓住窗口内任意一点平移。点在外面时先把窗口移到指针下，再按实际位置抓取。
      const inside = time >= viewportStart && time <= viewportStart + viewportSpan
      const origin = inside ? viewportStart : clamp(time - viewportSpan / 2, 0, props.duration - viewportSpan)
      offset = time - origin
    }
    drag.value = { pointer: event.pointerId, offset }
    emit('scrub', true)
  }
  if (!drag.value) return
  if (viewportSpan === undefined) emit('seek', time)
  else emit('pan', clamp(roundTime(time - drag.value.offset), 0, props.duration - viewportSpan))
}
function finish(event: PointerEvent) {
  if (drag.value?.pointer !== event.pointerId) return
  drag.value = undefined
  emit('scrub', false)
}
</script>

<template>
  <div class="seek-wave" :class="{ pan: viewportSpan !== undefined, dragging: drag }"
    @pointerdown="track" @pointermove="track" @pointerup="finish" @pointercancel="finish"
    @lostpointercapture="finish" @pointerleave="hover = undefined">
    <Waveform :peaks="peaks" :duration="duration" :start="start" :span="span" :color="color" />
    <slot />
    <template v-if="hover">
      <span class="cursor" :style="{ left: hover.left }"></span>
      <time :style="{ left: 'clamp(43px, ' + hover.left + ', 100% - 43px)' }">{{ clock(hover.time) }}</time>
    </template>
  </div>
</template>

<style scoped>
.seek-wave { position: relative; cursor: crosshair; user-select: none; touch-action: none; }
.pan { cursor: grab; }
.pan.dragging { cursor: grabbing; }
.cursor, time { position: absolute; z-index: 6; top: 0; pointer-events: none; }
.cursor { height: 100%; border-left: 1px solid var(--secondary); }
time { transform: translateX(-50%); border-radius: 4px; color: var(--panel); background: var(--ink); font-size: 11px; font-variant-numeric: tabular-nums; font-weight: 700; padding: 1px 5px; }
</style>
