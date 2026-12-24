<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { time, hitTimeline as cfg } from '../catalog'
import { hits, position, seek } from '../player'
import { ppphWord } from '../editor/sheet-rules.mjs'

const bar = ref<HTMLElement>()
const mobile = ref(false),
  width = ref(1)
const win = computed(() => (mobile.value ? cfg.windowSec.mobile : cfg.windowSec.desktop))
const start = computed(() => position.value - win.value * cfg.pastRatio)
const translate = (t: number) =>
  'translate3d(' + (((t - start.value) * width.value) / win.value).toFixed(1) + 'px,0,0)'
const ticks = computed(() => {
  const step = win.value <= 5 ? 1 : 2,
    items = []
  for (let s = Math.max(0, Math.ceil(start.value / step) * step); s <= start.value + win.value; s += step)
    items.push(s)
  return items
})
const points = computed(() =>
  hits.value.map(({ t, kind, index, spacing, span }, id) => {
    const hold = kind === 'ppph' && ppphWord(index) === 'wu'
    const spec = { ...cfg.defaultHit, ...cfg.kinds[kind] }
    const scale = mobile.value ? (spec.mobileScale ?? 1.1) : 1
    const pixelsPerSec = width.value / win.value
    // A held Wu spans the full gap to Hai. Other marks stay centered on their hit.
    const maxWidth = Math.max(5, Math.floor(spacing * pixelsPerSec) - 2)
    const w = hold ? span * pixelsPerSec : Math.min(Math.round(spec.width * scale), maxWidth)
    const h = hold ? Math.round(4 * scale) : Math.round(spec.height * scale)
    return {
      id,
      t,
      hold,
      until: hold ? t + span : t,
      tolerance: Math.min(cfg.hitToleranceSec, spacing / 2),
      rotation: !hold && spec.rotate ? ' rotate(' + spec.rotate + 'deg)' : '',
      style: {
        width: w + 'px',
        height: h + 'px',
        margin: -h / 2 + 'px 0 0 ' + (hold ? 0 : -w / 2) + 'px',
        top: (cfg.lanes[spec.lane] ?? cfg.lanes.hand).top,
        background: spec.color,
        borderRadius: spec.radius,
      },
    }
  }),
)
const visible = computed(() => {
  const t = position.value,
    from = start.value - 0.15,
    to = start.value + win.value + 0.15
  return points.value
    .filter((p) => p.until >= from && p.t <= to)
    .map((p) => {
      const on = p.hold ? p.t <= t && t < p.until : Math.abs(p.t - t) < p.tolerance
      return {
        ...p,
        on,
        past: p.until < t - cfg.pastFadeSec,
        transform: translate(p.t) + p.rotation + (on && !p.hold ? ' scale(var(--hit-scale, 1.42))' : ''),
      }
    })
})
function resize() {
  width.value = bar.value?.clientWidth || 1
  mobile.value = innerWidth <= cfg.windowSec.mobileBreakpoint
}
onMounted(() => {
  resize()
  window.addEventListener('resize', resize)
})
onBeforeUnmount(() => window.removeEventListener('resize', resize))
let drag: { x: number; t: number; moved: boolean } | undefined
function begin(e: PointerEvent) {
  drag = { x: e.clientX, t: position.value, moved: false }
  bar.value!.setPointerCapture(e.pointerId)
}
function move(e: PointerEvent) {
  if (!drag) return
  const dx = e.clientX - drag.x
  if (Math.abs(dx) > 4) drag.moved = true
  if (drag.moved) seek(drag.t - (dx / width.value) * win.value)
}
function end(e: PointerEvent) {
  if (drag && !drag.moved && e.type === 'pointerup') {
    const rect = bar.value!.getBoundingClientRect()
    seek(start.value + ((e.clientX - rect.left) / rect.width) * win.value)
  }
  drag = undefined
}
</script>
<template>
  <div class="miniDock" :class="{ compact: mobile }">
    <div
      ref="bar"
      class="miniTrack"
      id="miniTrack"
      @pointerdown="begin"
      @pointermove="move"
      @pointerup="end"
      @pointercancel="end"
    >
      <div class="miniTicks" id="miniTicks">
        <i
          v-for="tick in ticks"
          :key="tick"
          class="miniTick sec"
          :data-s="time(tick)"
          :style="{ transform: translate(tick) }"
        ></i>
      </div>
      <div class="miniHits" id="miniHits">
        <i
          v-for="p in visible"
          :key="p.id"
          class="miniHit"
          :class="{ on: p.on, past: p.past, hold: p.hold }"
          :style="[p.style, { transform: p.transform }]"
        ></i>
      </div>
      <div class="miniPast" :style="{ '--past': cfg.pastRatio * 100 + '%' }"></div>
    </div>
  </div>
</template>
