<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import type { Cue, Line } from '../types'
import words from '../../source/locales/editor/zh-CN.json'
import Glyph from './Glyph.vue'
import { vocalKinds } from './sheet-rules.mjs'
import { normalizeSearch } from './track-search.mjs'
import { clock } from './useAudio'

const props = defineProps<{
  lines: Line[]; rows: { id: string; cue: Cue }[]; calls: Record<string, [string, string]>
  currentLine: number; selectedId: string; position: number; anchor?: number
}>()
const emit = defineEmits<{ jump: [time: number]; select: [id: string] }>()
const labels = words.navigator
const events = ref(false), browsing = ref(false), searching = ref(false), query = ref('')
const list = ref<HTMLElement>(), input = ref<HTMLInputElement>(), searchButton = ref<HTMLButtonElement>()
const searchLabel = computed(() => events.value ? labels.callsSearch : labels.lyricsSearch)
const entries = computed(() => {
  if (!events.value) return props.lines.map(({ at, text }, i) => ({
    id: String(i), at, text, key: normalizeSearch(text), lane: '',
  }))
  return props.rows.map(({ id, cue }) => {
    const kind = props.calls[cue.kind]?.[0] ?? cue.kind
    const text = cue.label && !cue.label.startsWith(kind) ? kind + ' · ' + cue.label : cue.label || kind
    return { id, at: cue.at, text, key: normalizeSearch(text), lane: vocalKinds.includes(cue.kind) ? 'voice' : 'hand' }
  })
})
const results = computed(() => {
  const key = normalizeSearch(query.value)
  return key ? entries.value.filter(item => item.key.includes(key)) : entries.value
})
// Use stable keys between playback frames, including simultaneous hand and voice cues.
const active = computed(() => events.value
  ? props.rows.filter(({ cue }) => cue.at <= props.position && props.position < cue.end).map(row => row.id).join(',')
  : String(props.currentLine))
const live = computed(() => new Set(active.value.split(',')))
const current = computed(() => events.value
  ? Math.max(0, props.rows.findLastIndex(({ cue }) => cue.at <= props.position))
  : Math.max(0, props.currentLine))

function center(index: number) {
  const el = list.value
  const row = el?.children[index] as HTMLElement | undefined
  if (el && row) el.scrollTop = row.offsetTop + (row.offsetHeight - el.clientHeight) / 2
}
function resume() {
  browsing.value = false
  center(current.value)
}
watch([current, events], () => {
  if (!browsing.value && !searching.value) center(current.value)
}, { flush: 'post' })
watch(query, () => { if (list.value) list.value.scrollTop = 0 }, { flush: 'post' })
async function search(open: boolean) {
  searching.value = open
  query.value = ''
  await nextTick()
  if (open) {
    center(0)
    input.value?.focus({ preventScroll: true })
  } else {
    resume()
    searchButton.value?.focus({ preventScroll: true })
  }
}
function activate(index: number) {
  const item = results.value[index]
  if (!item) return
  if (events.value) emit('select', item.id)
  else emit('jump', item.at)
}
function focusRow(index: number) {
  const row = list.value?.children[index] as HTMLElement | undefined
  if (!row || !results.value.length) return
  browsing.value = true
  row.focus({ preventScroll: true })
  center(index)
}
</script>

<template>
  <section class="panel navigator" :aria-label="words.lyrics + ' / ' + labels.calls">
    <header>
      <template v-if="searching">
        <input ref="input" v-model="query" type="search" :placeholder="searchLabel" :aria-label="searchLabel"
          @keydown.esc.prevent="search(false)" @keydown.down.prevent="focusRow(0)"
          @keydown.enter.prevent="!$event.isComposing && activate(0)" />
        <small role="status">{{ results.length }}</small>
        <button :aria-label="labels.close" :title="labels.close" @click="search(false)"><Glyph name="close" :size="16" /></button>
      </template>
      <template v-else>
        <button :aria-pressed="!events" @click="events = false; resume()">{{ words.lyrics }} <small>{{ lines.length }}</small></button>
        <button :aria-pressed="events" @click="events = true; resume()">{{ labels.calls }} <small>{{ rows.length }}</small></button>
        <button class="return" :title="browsing ? labels.resume : labels.pause" :aria-label="browsing ? labels.resume : labels.pause"
          @click="browsing ? resume() : browsing = true">
          <template v-if="browsing">{{ labels.resume }}</template>
          <Glyph v-else name="target" :size="16" />
        </button>
        <button ref="searchButton" :aria-label="searchLabel" :title="searchLabel" @click="search(true)"><Glyph name="search" :size="16" /></button>
      </template>
    </header>
    <div ref="list" v-memo="[results, active, current, selectedId, anchor, searching]" class="entries"
      @wheel="browsing = true" @touchmove="browsing = true" @pointerdown.self="browsing = true"
      @keydown.esc="searching && ($event.preventDefault(), search(false))">
      <button v-for="(item, i) in results" :key="item.id" :tabindex="i === (searching ? 0 : current) ? 0 : -1"
        :class="{ live: live.has(item.id), selected: events ? selectedId === item.id : anchor === item.at }"
        :aria-current="live.has(item.id)" :title="item.text" @click="activate(i)"
        @keydown.up.prevent="focusRow(i - 1)" @keydown.down.prevent="focusRow(i + 1)"
        @keydown.home.prevent="focusRow(0)" @keydown.end.prevent="focusRow(results.length - 1)">
        <time>{{ clock(item.at, events ? 3 : 1) }}</time>
        <Glyph v-if="item.lane" :class="item.lane" :name="item.lane" :size="15" />
        <span>{{ item.text }}</span>
      </button>
      <p v-if="!results.length" class="muted">{{ labels.empty }}</p>
    </div>
  </section>
</template>

<style scoped>
.navigator { display: flex; flex-direction: column; height: 265px; padding: 10px; gap: 8px; }
header { display: flex; align-items: center; gap: 4px; }
header button { padding-inline: 6px; min-height: 32px; min-width: 30px; gap: 5px; }
header input[type=search] { flex: 1; min-height: 32px; }
header .return { margin-left: auto; color: var(--accent); font-size: 12px; }
small { font-size: 11px; font-variant-numeric: tabular-nums; color: var(--muted); }
.entries { position: relative; overflow: auto; overscroll-behavior: contain; scrollbar-width: thin; flex: 1; }
.entries button {
  width: 100%; min-height: 33px; padding: 4px 6px; justify-content: start; text-align: left;
  background: transparent; border-color: transparent; border-radius: 6px; outline-offset: -2px;
}
.entries button.live { border-color: #54659c; background: #303959; }
time { flex-shrink: 0; color: #aab9de; font-size: 11px; font-variant-numeric: tabular-nums; }
.selected time { color: #ffe4a8; }
.entries span { overflow: hidden; text-overflow: ellipsis; }
.entries p { text-align: center; margin-top: 24px; }
</style>
