<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import words from '../../source/locales/editor/zh-CN.json'
import { searchTracks, type EditorTrack } from './track-search.mjs'
import Glyph from './Glyph.vue'

const props = defineProps<{ tracks: EditorTrack[]; current?: string; disabled: boolean }>()
const emit = defineEmits<{ select: [id: string] }>()
const modal = ref<HTMLDialogElement>()
const input = ref<HTMLInputElement>()
const results = ref<HTMLElement>()
const query = ref('')
const active = ref(0)
const open = ref(false)
const storageKey = 'pjsk.editor.recent'
const recent = ref<string[]>([])
try {
  const saved = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
  if (Array.isArray(saved)) recent.value = [...new Set(saved.filter(id => typeof id === 'string'))].slice(0, 6)
} catch {}
watch(() => props.current, id => {
  if (!id) return
  recent.value = [id, ...recent.value.filter(previous => previous !== id)].slice(0, 6)
  try { localStorage.setItem(storageKey, JSON.stringify(recent.value)) } catch {}
}, { immediate: true })

const previous = computed(() => recent.value
  .filter(id => id !== props.current)
  .flatMap(id => props.tracks.filter(t => t.id === id)))
const filtered = computed(() => {
  if (query.value.trim()) return searchTracks(props.tracks, query.value)
  return [...previous.value, ...props.tracks.filter(t => !previous.value.includes(t))]
})
const count = (n: number) => words.trackCount.replace('{n}', String(n))
const showRecent = computed(() => !query.value.trim() && previous.value.length > 0)
const shortcut = /Mac/.test(navigator.platform) ? '⌘ K' : 'Ctrl K'

async function show() {
  if (props.disabled || open.value) return
  query.value = ''
  active.value = 0
  open.value = true
  await nextTick()
  modal.value?.showModal()
  input.value?.focus()
}
defineExpose({ show })
function choose(track?: EditorTrack) {
  if (!track || props.disabled) return
  modal.value?.close()
  if (track.id !== props.current) emit('select', track.id)
}
function clear() {
  query.value = ''
  input.value?.focus()
}
watch(query, () => {
  active.value = 0
  if (results.value) results.value.scrollTop = 0
})
function navigate(e: KeyboardEvent) {
  if (e.isComposing || e.keyCode === 229) return
  if (e.key === 'Enter') {
    e.preventDefault()
    choose(filtered.value[active.value])
    return
  }
  const delta = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
  const total = filtered.value.length
  if (!delta || !total) return
  e.preventDefault()
  active.value = (active.value + delta + total) % total
  results.value?.querySelector('#track-' + active.value)?.scrollIntoView({ block: 'nearest' })
}
</script>

<template>
  <button class="song-search" :disabled="disabled" aria-haspopup="dialog" :aria-label="words.search" @click="show">
    <Glyph name="search" /><span>{{ words.search }}</span><span class="search-count">{{ count(tracks.length) }}</span>
    <kbd>{{ shortcut }}</kbd>
  </button>
  <dialog ref="modal" class="picker" :aria-label="words.search" @close="open = false"
    @click.self="modal?.close()" @keydown.stop>
    <div v-if="open" class="picker-body">
      <div class="query">
        <Glyph name="search" :size="22" />
        <input ref="input" v-model="query" role="combobox" aria-controls="song-options" aria-expanded="true"
          :aria-activedescendant="filtered.length ? 'track-' + active : undefined" :aria-label="words.search"
          :placeholder="words.searchHint" autocomplete="off" spellcheck="false" autofocus @keydown="navigate" />
        <button v-if="query" class="icon-button" :aria-label="words.clearSearch" @click="clear"><Glyph name="close" /></button>
        <button :aria-label="words.close" @click="modal?.close()">Esc</button>
      </div>
      <div class="result-head">
        <strong role="status">{{ query.trim() ? words.found : words.allTracks }} · {{ count(filtered.length) }}</strong>
        <span>{{ words.searchHelp }}</span>
      </div>
      <div id="song-options" ref="results" role="listbox" :aria-label="words.track" class="results">
        <template v-for="(track, i) in filtered" :key="track.id">
          <div v-if="showRecent && (i === 0 || i === previous.length)" class="group" role="presentation">{{ i === 0 ? words.recent : words.allTracks }}</div>
          <div :id="'track-' + i" role="option" :aria-selected="active === i" :aria-current="track.id === current"
            class="result" @pointermove="active = i" @click="choose(track)">
            <img :src="'/__editor/tracks/' + track.id + '/cover'" width="42" height="42" alt="" loading="lazy" />
            <div class="identity">
              <strong :title="track.title">{{ track.title }}</strong>
              <span>{{ track.artist }} · {{ track.units.join(' / ') }}</span>
            </div>
            <Glyph v-if="track.id === current" name="check" class="current" />
            <span v-if="track.id === current" class="sr-only">{{ words.currentTrack }}</span>
            <span class="number">{{ track.id }}</span>
          </div>
        </template>
        <p v-if="!filtered.length" class="no-results">{{ words.noTracks }}<button @click="clear">{{ words.clearSearch }}</button></p>
      </div>
      <footer><span><kbd>↑</kbd> <kbd>↓</kbd> {{ words.selectTrack }}</span><span><kbd>Enter</kbd> {{ words.openTrack }}</span><span><kbd>Esc</kbd> {{ words.close }}</span></footer>
    </div>
  </dialog>
</template>

<style scoped>
.song-search { justify-content: flex-start; gap: 9px; width: clamp(230px, 29vw, 440px); padding: 0 9px 0 12px; color: var(--ink); background: var(--panel-deep); border-color: var(--control-edge); }
.song-search svg { color: var(--accent); }
.search-count { font-size: 11px; color: var(--muted); }
kbd { padding: 2px 5px; font-family: inherit; font-size: 11px; border: 1px solid var(--control-edge); border-radius: 4px; background: var(--control); color: var(--secondary); }
.song-search kbd { margin-left: auto; }
@media (max-width: 600px) {
  .song-search { width: auto; padding-inline: 8px; gap: 5px; }
  .song-search kbd { display: none; }
}
.picker { width: min(590px, 94vw); margin: min(12vh, 110px) auto auto; }
.picker-body { display: flex; flex-direction: column; max-height: min(76vh, 638px); }
.query, .result-head, .result, footer { display: flex; align-items: center; gap: 12px; }
.query { border-bottom: 1px solid var(--edge); padding: 12px 16px; color: var(--accent); }
.query input { flex: 1; font-size: 16px; padding: 0; background: transparent; color: var(--ink); border: none; outline: 0; }
.query input::placeholder { color: var(--muted); }
.query button { color: var(--muted); padding-inline: 7px; min-height: 28px; }
.result-head, .group, footer { font-size: 12px; color: var(--muted); }
.result-head { justify-content: space-between; padding: 12px 18px 8px; }
.group { padding: 8px 10px 4px; color: var(--accent); }
.results { overflow-y: auto; overscroll-behavior: contain; padding: 0 8px 8px; }
.result { border-radius: 8px; padding: 7px 10px; cursor: pointer; border: 1px solid transparent; }
.result[aria-selected=true] { background: var(--selected); border-color: var(--selected-edge); }
.result img { border-radius: 6px; background: var(--control); }
.identity { display: grid; min-width: 0; gap: 3px; flex: 1; }
.identity > * { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.identity strong { font-size: 15px; }
.identity span, .number { color: var(--secondary); font-size: 12px; }
.number { font-variant-numeric: tabular-nums; }
.current { color: var(--loop); }
.no-results { padding: 6% 0; text-align: center; color: var(--muted); font-size: 14px; }
.no-results button { display: flex; margin: 12px auto; }
footer { justify-content: flex-end; padding: 12px 18px; border-top: 1px solid var(--edge); gap: 18px; }
</style>
