<script lang="ts">
const paths: Record<string, string> = {
  menu: 'M3 6h18M3 12h18M3 18h18',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  shuffle: 'M3 6h3c6 0 6 12 12 12h3m-3-3 3 3-3 3M3 18h3q2 0 4-3M14 9q2-3 4-3h3m-3-3 3 3-3 3',
  cheer: 'M4 10 16 5v14L4 14Q1 12 4 10ZM16 3v18M6 15l2 6h4l-2-5M20 7l2-2M20 12h3M20 17l2 2',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  guide: 'M2 9l10-5 10 5-10 5zM6 11v6q6 5 12 0v-6m4-2v7',
  globe: 'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0ZM2 12h20M12 2q-9 10 0 20 9-10 0-20z',
  catalog: 'M3 5h2m4 0h12M3 12h2m4 0h12M3 19h2m4 0h12',
  live: 'M3 5h18v4a3 3 0 0 0 0 6v4H3v-4a3 3 0 0 0 0-6zm12 0v2m0 4v2m0 4v2',
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  moon: 'M21 14A9 9 0 0 1 10 3a9.3 9.3 0 1 0 11 11Z',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
  search: 'M17 10.5a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM15.3 15.3 21 21',
  x: 'M6 6l12 12M6 18 18 6',
  down: 'M6 9l6 6 6-6',
  up: 'M6 15l6-6 6 6',
  next: 'm9 6 6 6-6 6',
  back: 'm15 6-6 6 6 6',
  play: 'M6 4q0-2 2-1l13 8q1 1 0 2L8 21q-2 1-2-1Z',
  pause: 'M5 4h5v16H5zm9 0h5v16h-5z',
  prev: 'M5 4h2v16H5zM19 4 8 12l11 8z',
  skip: 'M17 4h2v16h-2zM5 4l11 8-11 8z',
  repeat: 'M3 11V8q0-3 3-3h14m-3-3 3 3-3 3m4 5v3q0 3-3 3H4m3 3-3-3 3-3',
  sound: 'M3 9v6h4l6 5V4L7 9zm13 0q3 3 0 6m3-9q6 6 0 12',
  mute: 'M3 9v6h4l6 5V4L7 9zm14 1 5 5m0-5-5 5',
  locate:
    'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0ZM12 1v5m0 12v5M1 12h5m12 0h5m-10 0a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z',
  external: 'M14 4h6v6m0-6L9 15m1-10H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-5',
  waves: 'M3 10v4m4-7v10m5-14v18m5-14v10m4-7v4',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 11v6m0-10v.2',
  sort: 'M7 20V4L3 8m14-4v16l4-4',
  reply: 'M10 5l-7 6 7 6m-7-6h11q7 0 7 8',
  sing: 'M9 17V5l11-2v12M9 9l11-2M9 17a3.5 2.7 0 1 1-7 0 3.5 2.7 0 1 1 7 0Zm11-2a3.5 2.7 0 1 1-7 0 3.5 2.7 0 1 1 7 0Z',
  fast: 'M2 20l3-4m-2-2L12 3l4 4-9 11zM12 12l4 4-4 4m6-8 4 4-4 4',
  choreo: 'M14 5a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM3 7l8 4 5-1 5-6m-10 7 1 5-6 5m6-5 5-1 2 6',
  special: 'M12 2l10 10-10 10L2 12zM12 9v6m-3-3h6',
  tap: 'M3 20l3-4m-2-2L14 3l4 4-10 11zM13 15h9m-3-3 3 3-3 3',
  hit: 'M4 20l4-4m-2-2L17 3l4 4-11 11zM20 13v6h-6m1-5 5 5',
  jump: 'M3 21l3-4m-2-2 8-11 4 3-8 11zM19 19V6m-3 3 3-3 3 3',
  wave: 'M2 15Q4 5 10 10T22 9M4 19Q6 13 10 15T20 16',
  raise: 'M12 21V3m-5 5 5-5 5 5M4 20q3-3 3-8m13 8q-3-3-3-8',
  ppph: 'M19 17V5m-4 4 4-4 4 4M2 16v.1m5-.1v.1m5-.1v.1',
  alert: 'M2 10v5h4l7 4V5L6 10zM6 15l2 6M17 9q3 3 0 6m3-9q5 6 0 12',
  clap: 'M3 17l2-7q1-2 2 0l-1 4 5-8q2-2.5 2 1l-3 6 3-3q2-1 1.5 1.5L10 19q-1 2-3 2zM13 19l3.5-4 1-4q1-2 2 0l1 5q.3 3-3.5 5M6 5 4 3m12 2 1-3m2 5 3-1',
}
</script>
<script setup lang="ts">
defineProps<{ name: string; size?: number }>()
</script>
<template>
  <svg
    aria-hidden="true"
    :width="size ?? 19"
    :height="size ?? 19"
    viewBox="0 0 24 24"
    :fill="['play', 'pause', 'prev', 'skip'].includes(name) ? 'currentColor' : 'none'"
    :stroke="['play', 'pause', 'prev', 'skip'].includes(name) ? 'none' : 'currentColor'"
    stroke-width="1.85"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <path :d="paths[name]" />
  </svg>
</template>
