<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import type { Cue, Line, Section } from '../types'
import { cueRanges } from '../cueRuns.mjs'
import Icon from '../components/Icon.vue'
import words from '../../source/locales/editor/zh-CN.json'
import Glyph from './Glyph.vue'
import { vocalKinds } from './sheet-rules.mjs'
import { normalizeSearch } from './track-search.mjs'
import { clock } from './useAudio'

const props = defineProps<{
  lines: Line[]; sections: Section[]; rows: { id: string; cue: Cue }[]; calls: Record<string, [string, string]>
  currentLine: number; selectedId: string; position: number; anchor?: number
}>()
const emit = defineEmits<{ jump: [time: number]; select: [id: string] }>()
const labels = words.navigator
const events = ref(false), browsing = ref(false), searching = ref(false), query = ref('')
const list = ref<HTMLElement>(), input = ref<HTMLInputElement>(), searchButton = ref<HTMLButtonElement>()
const searchLabel = computed(() => events.value ? labels.callsSearch : labels.lyricsSearch)
const markers = computed(() => props.rows.map(({ id, cue }) => {
  const kind = props.calls[cue.kind]?.[0] ?? cue.kind
  const text = cue.label && !cue.label.startsWith(kind) ? kind + ' · ' + cue.label : cue.label || kind
  const title = text + ' · ' + clock(cue.at) + ' – ' + clock(cue.end)
  const voice = vocalKinds.includes(cue.kind)
  const reply = cue.kind === 'reply' && (cue.hits?.length ?? 0) > 6 ? cue.label.split(' ') : undefined
  const badge = reply && reply.every(word => word === reply[0]) ? kind + ' · ' + reply[0] + ' ×' + reply.length
    : cue.kind === 'sing' ? kind : text
  return { id, cue, kind, text, title, badge, voice, key: normalizeSearch(text) }
}))

type Call = typeof markers.value[number]
function phrase(text: string, marks: Call[]) {
  const sung = marks.flatMap(({ cue }) => {
    if (cue.kind !== 'sing') return []
    const part = cue.label.replace(/[!！]$/, '').replace(/ ×\d+$/, '')
    const start = part ? text.indexOf(part) : -1
    const count = cue.label.includes('×') ? (cue.hits?.length ?? 1) : 1
    return start < 0 ? [] : [[start, Math.min(text.length, start + part.length * count)]]
  })
  const edges = [...new Set([0, ...sung.flat(), text.length])].sort((a, b) => a - b)
  return edges.slice(1).map((end, i) => ({
    text: text.slice(edges[i], end), sung: sung.some(([a, b]) => a <= edges[i] && end <= b),
  }))
}

// 复用正式页的换手和收势边界，保留每个可单独编辑的 Call。
const ranges = computed(() => cueRanges(props.rows.map(row => row.cue), props.lines, props.sections))
const entries = computed(() => {
  if (events.value) return markers.value.map(call => ({
    id: call.id, at: call.cue.at, key: call.key, call,
  }))
  const sections = new Map(props.sections.map(section => [section.at, section.name]))
  const marks = props.lines.map(() => [] as Call[])
  markers.value.forEach((call, i) => {
    const { first, last } = ranges.value[i]
    for (let j = first; j <= last; j++) marks[j].push(call)
  })
  return props.lines.map(({ at, text }, i) => {
    const annotations = marks[i].sort((a, b) => Number(a.voice) - Number(b.voice))
    return {
      id: String(i), at, text, section: sections.get(at), marks: annotations, parts: phrase(text, annotations),
      key: [normalizeSearch(text), ...annotations.map(mark => mark.key)].join(' '),
    }
  })
})
const results = computed(() => {
  const key = normalizeSearch(query.value)
  return key ? entries.value.filter(item => item.key.includes(key)) : entries.value
})
// Use stable keys between playback frames, including simultaneous hand and voice cues.
const active = computed(() => props.rows.filter(({ cue }, i) =>
  cue.at <= props.position && props.position < (events.value ? cue.end : ranges.value[i].until),
).map(row => row.id).join(','))
const live = computed(() => new Set(active.value.split(',')))
const current = computed(() => events.value
  ? Math.max(0, props.rows.findLastIndex(({ cue }) => cue.at <= props.position))
  : Math.max(0, props.currentLine))
const focused = ref<number>()
const tabRow = computed(() => focused.value ?? (searching.value ? 0 : current.value))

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
  const row = list.value?.children[index]?.querySelector('button')
  if (!row || !results.value.length) return
  browsing.value = true
  row.focus({ preventScroll: true })
  center(index)
}
</script>

<template>
  <section class="panel navigator" :aria-label="labels.paired">
    <header>
      <template v-if="searching">
        <input ref="input" v-model="query" type="search" :placeholder="searchLabel" :aria-label="searchLabel"
          @keydown.esc.prevent="search(false)" @keydown.down.prevent="focusRow(0)"
          @keydown.enter.prevent="!$event.isComposing && activate(0)" />
        <small role="status">{{ results.length }}</small>
        <button :aria-label="labels.close" :title="labels.close" @click="search(false)"><Glyph name="close" :size="16" /></button>
      </template>
      <template v-else>
        <button :aria-pressed="!events" @click="events = false; resume()">{{ labels.paired }} <small>{{ lines.length }}</small></button>
        <button :aria-pressed="events" @click="events = true; resume()">{{ labels.calls }} <small>{{ rows.length }}</small></button>
        <button class="return" :title="browsing ? labels.resume : labels.pause" :aria-label="browsing ? labels.resume : labels.pause"
          @click="browsing ? resume() : browsing = true">
          <template v-if="browsing">{{ labels.resume }}</template>
          <Glyph v-else name="target" :size="16" />
        </button>
        <button ref="searchButton" :aria-label="searchLabel" :title="searchLabel" @click="search(true)"><Glyph name="search" :size="16" /></button>
      </template>
    </header>
    <div ref="list" v-memo="[results, active, currentLine, selectedId, anchor, tabRow]" class="entries"
      @focusout="focused = undefined"
      @wheel="browsing = true" @touchmove="browsing = true" @pointerdown.self="browsing = true"
      @keydown.esc="searching && ($event.preventDefault(), search(false))">
      <div v-for="(item, i) in results" :key="item.id" @focusin="focused = i"
        @keydown.up.prevent="focusRow(i - 1)" @keydown.down.prevent="focusRow(i + 1)"
        @keydown.home.prevent="focusRow(0)" @keydown.end.prevent="focusRow(results.length - 1)">
        <button v-if="'call' in item" class="row event" :tabindex="i === tabRow ? 0 : -1"
          :class="{ live: live.has(item.id), selected: selectedId === item.id }"
          :aria-current="live.has(item.id)" :title="item.call.title" @click="activate(i)">
          <time>{{ clock(item.at) }}</time>
          <Icon :class="item.call.voice ? 'voice' : 'hand'" :name="item.call.cue.kind" :size="16" />
          <span>{{ item.call.text }}</span>
        </button>
        <template v-else>
          <div v-if="item.section" class="section">{{ item.section }}</div>
          <div class="row pair" :class="{ live: item.at === lines[currentLine]?.at, selected: anchor === item.at }">
            <button class="lyric" :tabindex="i === tabRow ? 0 : -1"
              :aria-current="item.at === lines[currentLine]?.at" :title="clock(item.at) + ' · ' + item.text" @click="activate(i)">
              <time>{{ clock(item.at, 1) }}</time>
              <span><span v-for="(part, j) in item.parts" :key="j" :class="{ sung: part.sung }">{{ part.text }}</span></span>
            </button>
            <div v-if="item.marks.length" class="marks">
              <button v-for="mark in item.marks" :key="mark.id" :tabindex="i === tabRow ? 0 : -1"
                :class="[mark.voice ? 'voice' : 'hand', { carry: mark.cue.line !== item.at, chosen: mark.id === selectedId,
                  playing: live.has(mark.id) && item.at === lines[currentLine]?.at }]"
                :title="(mark.cue.line === item.at ? '' : labels.continuous + ' · ') + mark.title"
                @click="emit('select', mark.id)">
                <Icon :name="mark.cue.kind" :size="15" />
                <span v-if="mark.cue.line !== item.at" class="sr-only">{{ labels.continuous }}</span>
                <span>{{ mark.cue.line !== item.at ? mark.kind : mark.badge }}</span>
                <time v-if="mark.cue.line === item.at">{{ clock(mark.cue.at) }}</time>
              </button>
            </div>
          </div>
        </template>
      </div>
      <p v-if="!results.length" class="muted">{{ labels.empty }}</p>
    </div>
  </section>
</template>

<style scoped>
.navigator { display: flex; flex-direction: column; min-height: clamp(380px, 47vh, 500px); padding: 10px; gap: 8px; container-type: size; }
header { display: flex; align-items: center; gap: 4px; }
header button { padding-inline: 6px; min-height: 32px; min-width: 30px; gap: 5px; }
header input[type=search] { flex: 1; min-height: 32px; }
header .return { margin-left: auto; color: var(--accent); font-size: 12px; }
small { font-size: 11px; font-variant-numeric: tabular-nums; color: var(--muted); }
.entries { position: relative; overflow: auto; overscroll-behavior: contain; scrollbar-width: thin; flex: 1; }
.entries p { text-align: center; margin-top: 24px; }
.entries button { outline-offset: -2px; border-radius: 6px; white-space: normal; overflow-wrap: anywhere; text-align: left; }
.section { display: flex; align-items: center; gap: 9px; padding: 5px 7px; font-size: 12px; font-weight: 650; color: var(--loop); }
.section::after { content: ''; flex: 1; height: 1px; background: var(--edge); }
.row { width: 100%; display: flex; align-items: center; gap: 6px; border: 1px solid transparent; border-radius: 7px; }
.row.event, .lyric { background: transparent; border-color: transparent; min-height: 34px; padding: 5px 6px; justify-content: start; }
.pair { border-bottom-color: color-mix(in srgb, var(--edge) 54%, transparent); }
.pair:has(button:hover) { background: var(--panel-deep); }
.row.live { border-color: var(--selected-edge); background: var(--selected); }
.row.live .lyric { font-weight: 600; }
time { flex-shrink: 0; color: var(--secondary); font-size: 11px; font-weight: 500; font-variant-numeric: tabular-nums; }
.selected time { color: var(--playhead); }
.lyric { flex: 1; font-size: 14px; line-height: 1.5; }
.sung { text-decoration: underline 2px var(--voice); text-underline-offset: 3px; }
.marks { display: flex; flex-wrap: wrap; gap: 4px; max-width: 50%; justify-content: end; padding: 3px 5px 3px 0; }
.marks button { max-width: 100%; min-height: 27px; padding: 3px 6px; gap: 4px; font-size: 12px; }
.marks time { color: inherit; font-size: 10px; padding-left: 5px; border-left: 1px solid color-mix(in srgb, currentColor 28%, transparent); }
.marks .hand { background: var(--hand-bg); border-color: var(--hand-edge); }
.marks .voice { background: var(--voice-bg); border-color: var(--voice-edge); }
.marks .carry { background: transparent; border-style: dashed; }
.marks .playing { border-color: currentColor; }
.marks .chosen { box-shadow: inset 0 0 0 1px var(--playhead); }
@container (max-width: 645px) {
  .marks time { display: none; }
}
@container (max-width: 470px) {
  .pair { flex-wrap: wrap; gap: 0; }
  .lyric { flex-basis: 190px; }
  .marks { margin-left: auto; max-width: 100%; padding-left: 6px; }
}
@container (max-width: 300px) {
  header button small { display: none; }
  .lyric { flex-basis: 160px; }
}
@media (max-width: 600px) {
  .navigator { min-height: 340px; }
}
</style>
