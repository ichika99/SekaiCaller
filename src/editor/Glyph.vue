<script setup lang="ts">
defineProps<{ name: string; size?: number }>()
const paths: Record<string, string> = {
  logo: 'M3 12h2l2-6 3 12 4-14 3 12 2-4h2',
  play: 'm9 5 11 7-11 7z',
  pause: 'M9 5v14m6-14v14',
  back: 'M4 7v5h5m-5 0a8 8 0 1 1 2 5',
  forward: 'M20 7v5h-5m5 0a8 8 0 1 0-2 5',
  loop: 'm17 2 4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4m14-1v2a3 3 0 0 1-3 3H3',
  undo: 'M9 5 4 10l5 5m-5-5h10a5 5 0 0 1 0 10h-3',
  redo: 'm15 5 5 5-5 5m5-5H10a5 5 0 0 0 0 10h3',
  history: 'M3 4v6h6M3 10a9 9 0 1 1 1 7M12 7v5l3 2',
  sun: 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  moon: 'M21 13.3A9.4 9.4 0 0 1 10.7 3a9 9 0 1 0 10.3 10.3Z',
  save: 'M4 3h13l3 3v15H4zM8 3v6h8V3M8 21v-8h8v8',
  volume: 'M4 9v6h4l5 4V5L8 9zm12-1a6 6 0 0 1 0 8m2-10a9 9 0 0 1 0 12',
  target: 'M12 2v4m0 12v4M2 12h4m12 0h4m-3 0a7 7 0 1 1-14 0 7 7 0 0 1 14 0z',
  plus: 'M12 5v14M5 12h14',
  copy: 'M9 8h10a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2V9a1 1 0 0 1 1-1ZM15 5V3H3v12h2',
  paste: 'M8 5H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1h-3M8 3h8v4H8zM8 12h8m-8 4h6',
  close: 'm6 6 12 12M18 6 6 18',
  remove: 'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  hand: 'M4 16h4l4-8 3 8h5',
  voice: 'M9 5v14m-4-9v4m8-11v18m4-14v10m4-7v4',
  waveform: 'M3 10v4m4-7v10m5-14v18m5-14v10m4-7v4',
  search: 'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0ZM15 15l6 6',
  down: 'm6 9 6 6 6-6',
  prev: 'm15 6-6 6 6 6',
  next: 'm9 6 6 6-6 6',
  check: 'm4 12 5 5L20 6',
  muted: 'M4 9v6h4l5 4V5L8 9zm13 1 5 5m0-5-5 5',
  lyrics: 'M4 6h16M4 12h12M4 18h9',
  edit: 'm15 5 4 4M4 20l4.5-1L21 6.5 17.5 3 5 15.5z',
}
</script>

<template>
  <svg aria-hidden="true" :width="size ?? 18" :height="size ?? 18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">
    <path :d="paths[name]" :fill="name === 'play' ? 'currentColor' : 'none'" />
  </svg>
</template>
