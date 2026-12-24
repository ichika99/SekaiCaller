<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import type { Cue, Line, Section } from '../types'
import words from '../../source/locales/editor/zh-CN.json'
import Glyph from './Glyph.vue'
import Waveform from './Waveform.vue'
import TrackRecords from './TrackRecords.vue'
import type { References, Review } from './records'
import { alertLabel, cuePoints, isIntervalKind, ppphLabel, ppphRounds, ppphWord, sheetIssues, usesHands, vocalKinds } from './sheet-rules.mjs'
import { clamp, clock, roundTime, useAudio, type Loop } from './useAudio'

type Row = { id: string; cue: Cue }
type Track = { id: string; title: string }
type SheetData = {
  id: string; duration: number; revision: string; lines: Line[]; sections: Section[]; rows: Row[]
  references: References; review: Review
}
type Catalog = { tracks: Track[]; defaultId: string; calls: Record<string, [string, string]> }
type Target = 'whole' | 'at' | 'end' | number
type Issue = { id?: string; message: string }
const voices = new Set(vocalKinds)
const base = '/__editor/tracks'
const catalog = shallowRef<Catalog>()
const sheet = shallowRef<SheetData>()
const rows = shallowRef<Row[]>([]), savedRows = shallowRef<Row[]>([])
const past = shallowRef<Row[][]>([]), future = shallowRef<Row[][]>([])
const selectedId = ref(''), target = ref<Target>('whole')
const duration = computed(() => sheet.value?.duration ?? 0)
const currentTrack = computed(() => catalog.value?.tracks.find(t => t.id === sheet.value?.id))
const ordered = computed(() => [...rows.value].sort((a, b) => a.cue.at - b.cue.at))
const pointList = computed(() => ordered.value.flatMap(({ cue: c }) => cuePoints(c).map((at, i) => ({
  at, voice: voices.has(c.kind), accent: c.kind === 'ppph' ? ppphWord(i) === 'hai' : i === 0 || c.kind === 'jump',
}))).sort((a, b) => a.at - b.at))
const loop = ref<Loop>({ a: null, b: null, enabled: false })
const { position, playing, rate, volume, clicks, audioError, waveError, peaks, seek, play, toggle, toggleClicks, load } = useAudio(duration, loop, pointList)
const chart = ref<HTMLElement>()
const selected = computed(() => rows.value.find(r => r.id === selectedId.value))
const interval = computed(() => !!selected.value && isIntervalKind(selected.value.cue.kind))
const loading = ref(true), loadError = ref(''), saving = ref(false), note = ref(''), notice = ref(''), saveError = ref(''), pendingTrack = ref('')
const remoteIssues = shallowRef<Issue[]>([])
const signature = (list: Row[]) => JSON.stringify(list.map(({ id, cue: c }) => [id, c.kind, c.line, c.label, c.at, c.end, c.hits ?? null]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))))
const specialNote = ref('')
const rowsDirty = computed(() => signature(rows.value) !== signature(savedRows.value))
const dirty = computed(() => rowsDirty.value || specialNote.value !== (sheet.value?.review.specialNote ?? ''))
const issues = computed<Issue[]>(() => !sheet.value || !catalog.value ? [] : sheetIssues(
  { sections: sheet.value.sections, cues: ordered.value.map(r => r.cue) },
  sheet.value.lines, duration.value, catalog.value.calls,
).map(({ index, message }) => ({ id: index === undefined ? undefined : ordered.value[index].id, message })))
const activeIssues = computed(() => [...issues.value, ...remoteIssues.value])
const issueIds = computed(() => new Set(activeIssues.value.map(i => i.id)))
const actionKinds = computed(() => Object.entries(catalog.value?.calls ?? {}))
const zoomValues = [2, 4, 8, 16, 32]
const zoom = ref(8), start = ref(0), follow = ref(true), step = ref(10)
const span = computed(() => Math.min(zoom.value, duration.value))
const finish = computed(() => start.value + span.value)
const ticks = computed(() => {
  const gap = zoom.value <= 4 ? 0.5 : zoom.value <= 16 ? 1 : 4
  const result = []
  for (let t = Math.ceil(start.value / gap) * gap; t <= finish.value; t += gap) result.push(t)
  return result
})
const windowRows = computed(() => ordered.value.filter(({ cue: c }) => c.at < finish.value && c.end > start.value))
const lanes = computed(() => [
  { key: 'hand', name: words.hand, rows: windowRows.value.filter(({ cue }) => !voices.has(cue.kind)) },
  { key: 'voice', name: words.voice, rows: windowRows.value.filter(({ cue }) => voices.has(cue.kind)) },
])
const currentLine = computed(() => sheet.value?.lines.findLastIndex(l => l.at <= position.value) ?? -1)
const currentSection = computed(() => sheet.value?.sections.findLast(s => s.at <= position.value))
const nearbyLines = computed(() => {
  const lines = sheet.value?.lines ?? []
  const i = clamp(currentLine.value - 2, 0, Math.max(0, lines.length - 6))
  return lines.slice(i, i + 6)
})
const loopValid = computed(() => loop.value.a !== null && loop.value.b !== null && roundTime(loop.value.b - loop.value.a) >= 0.1)
const onScreen = (t: number) => t >= start.value && t <= finish.value
const pct = (t: number, origin = start.value, range = span.value) => clamp((t - origin) / range, 0, 1) * 100 + '%'
const blockStyle = (a: number, b: number, origin = start.value, range = span.value) => ({
  left: pct(a, origin, range), right: (100 - parseFloat(pct(b, origin, range))) + '%',
})
const cueDescription = (c: Cue) => c.label || catalog.value?.calls[c.kind]?.[0] || c.kind
const cueLabel = (c: Cue) => cueDescription(c) + ' · ' + clock(c.at)
const pointLabel = (c: Cue, i: number) => c.kind === 'ppph'
  ? (ppphRounds(i) + 1) + ' ' + (ppphWord(i) === 'wu' ? 'Wu' : 'Hai')
  : String(i + 1)
const val = (e: Event) => (e.target as HTMLInputElement).value
const kindName = (kind: string) => catalog.value?.calls[kind]?.[0] ?? kind
const sec = (n: number) => n.toFixed(3)

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init)
  const data = await response.json()
  if (!response.ok) throw Object.assign(new Error(data.error ?? words.saveFailed), { issues: data.issues })
  return data
}
async function openTrack(id: string) {
  loading.value = true
  loadError.value = ''
  try {
    const data = await request<SheetData>(base + '/' + id)
    sheet.value = data
    specialNote.value = data.review.specialNote ?? ''
    savedRows.value = rows.value = data.rows
    past.value = future.value = []
    selectedId.value = ''
    target.value = 'whole'
    note.value = notice.value = saveError.value = ''
    remoteIssues.value = []
    loop.value = { a: null, b: null, enabled: false }
    start.value = 0
    follow.value = true
    void load(base + '/' + id + '/audio')
  } catch (e) { loadError.value = (e as Error).message }
  finally { loading.value = false }
}
async function init() {
  loading.value = true
  try {
    catalog.value = await request<Catalog>(base)
    await openTrack(sheet.value?.id ?? catalog.value.defaultId)
  } catch (e) { loadError.value = (e as Error).message; loading.value = false }
}
function switchTrack(e: Event) {
  const id = val(e)
  if (id === sheet.value?.id) return
  if (dirty.value) {
    pendingTrack.value = id
    ;(e.target as HTMLSelectElement).value = sheet.value?.id ?? ''
  } else void openTrack(id)
}
function discard() {
  const id = pendingTrack.value
  pendingTrack.value = ''
  if (id) void openTrack(id)
}
function loadLane(a: number) {
  start.value = clamp(a, 0, Math.max(0, duration.value - span.value))
}
function reveal(t: number) {
  if (t < start.value || t > start.value + span.value * 0.93) loadLane(t - span.value * 0.23)
}
function jump(t: number) {
  const { a, b, enabled } = loop.value
  if (enabled && a !== null && b !== null && (t < a || t >= b)) loop.value = { ...loop.value, enabled: false }
  seek(t)
  reveal(t)
}
function changeZoom(value: number) {
  const center = onScreen(position.value) ? position.value : start.value + span.value / 2
  zoom.value = value
  loadLane(center - span.value * 0.45)
}
function seekPointer(e: PointerEvent, all = false) {
  if (e.button !== 0) return
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
  const ratio = clamp((e.clientX - r.left) / r.width, 0, 1)
  jump(all ? ratio * duration.value : start.value + ratio * span.value)
}
function setLoopPoint(which: 'a' | 'b') {
  const limits = { ...loop.value, [which]: roundTime(position.value) }
  if (limits.a !== null && limits.b !== null && limits.b < limits.a + 0.0999) {
    notice.value = words.loopOrder
    return
  }
  loop.value = limits
  notice.value = ''
}
function toggleLoop() {
  if (!loopValid.value) return
  const enabled = !loop.value.enabled
  loop.value = { ...loop.value, enabled }
  if (enabled && (position.value < loop.value.a! || position.value >= loop.value.b!)) jump(loop.value.a!)
}
function audition() {
  if (!selected.value) return
  const { at, end } = selected.value.cue
  const a = roundTime(Math.max(0, at - 0.65)), b = roundTime(Math.min(duration.value, end + 0.55))
  loop.value = { a, b, enabled: true }
  jump(a)
  void play()
}
function choose(id: string, part: Target = 'whole') {
  selectedId.value = id
  target.value = part
}
function changed() { notice.value = saveError.value = ''; remoteIssues.value = [] }
function record(before: Row[]) {
  if (signature(before) === signature(rows.value)) return
  past.value = [...past.value.slice(-79), before]
  future.value = []
  changed()
}
function replace(id: string, cue: Cue) {
  rows.value = rows.value.map(row => row.id === id ? { id, cue } : row)
}
function patch(part: Partial<Cue>) {
  const row = selected.value
  if (!row || saving.value) return
  const before = rows.value
  replace(row.id, { ...row.cue, ...part })
  record(before)
}
function reconcile() {
  if (!selected.value) selectedId.value = ''
  if (typeof target.value === 'number' && target.value >= (selected.value?.cue.hits?.length ?? 0)) target.value = 'whole'
  changed()
}
function undo() {
  if (!past.value.length || saving.value || drag) return
  future.value = [...future.value, rows.value]
  rows.value = past.value.at(-1)!
  past.value = past.value.slice(0, -1)
  reconcile()
}
function redo() {
  if (!future.value.length || saving.value || drag) return
  past.value = [...past.value, rows.value]
  rows.value = future.value.at(-1)!
  future.value = future.value.slice(0, -1)
  reconcile()
}
function countLabel(c: Cue, hits: number[]) {
  if (c.kind === 'ppph') return ppphLabel(hits.length)
  return voices.has(c.kind) ? c.label : c.label.replace(/ ×\d+$/, '') + (hits.length > 1 ? ' ×' + hits.length : '')
}
function relative(c: Cue, part: Target, time: number): Cue {
  const hits = c.hits ? [...c.hits] : undefined
  if (part === 'whole') {
    const d = roundTime(clamp(time - c.at, -c.at, duration.value - c.end))
    return { ...c, at: roundTime(c.at + d), end: roundTime(c.end + d), hits: hits?.map(t => roundTime(t + d)) }
  }
  if (part === 'end') return { ...c, end: roundTime(clamp(time, ((hits?.at(-1) ?? c.at) + 0.001), duration.value)) }
  if (part === 'at' || part === 0 && hits?.[0] === c.at) {
    const tied = hits?.[0] === c.at
    const limit = tied ? (hits?.[1] ?? c.end) - 0.001 : Math.min(hits?.[0] ?? c.end, c.end - 0.001)
    const at = roundTime(clamp(time, 0, limit))
    if (tied && hits) hits[0] = at
    return { ...c, at, hits }
  }
  if (hits && typeof part === 'number' && part >= 0 && part < hits.length) {
    hits[part] = roundTime(clamp(time, part ? hits[part - 1] + 0.001 : c.at, (hits[part + 1] ?? c.end) - 0.001))
    return { ...c, hits }
  }
  return c
}
const targetTime = (cue: Cue, part: Target) => part === 'end' ? cue.end : typeof part === 'number' ? cue.hits?.[part] ?? cue.at : cue.at
function moveTo(part: Target, time: number) {
  const row = selected.value
  if (!row || saving.value || !Number.isFinite(time)) return
  const before = rows.value
  replace(row.id, relative(row.cue, part, time))
  record(before)
}
function timeInput(e: Event, part: Target) {
  const input = e.target as HTMLInputElement
  choose(selectedId.value, part)
  if (input.value !== '') moveTo(part, input.valueAsNumber)
  if (selected.value) input.value = sec(targetTime(selected.value.cue, part))
}
function nudge(direction: number, amount = step.value) {
  if (!selected.value) jump(position.value + direction)
  else moveTo(target.value, targetTime(selected.value.cue, target.value) + direction * amount / 1000)
}
function setKind(kind: string) {
  const c = selected.value?.cue
  if (!c || c.kind === kind) return
  target.value = 'whole'
  if (isIntervalKind(kind)) {
    patch({ kind, hits: undefined, label: kindName(kind) })
    return
  }
  const hand = !voices.has(kind)
  const hits = hand || kind === 'alert' ? [...new Set([c.at, ...(c.hits ?? [])])] : c.hits
  const label = kind === 'alert' ? alertLabel : hand ? countLabel({ ...c, kind, label: kindName(kind) }, hits!) : voices.has(c.kind) ? c.label : ''
  patch({ kind, hits, label })
}
function addCue(voice: boolean) {
  if (!sheet.value || saving.value) return
  const at = roundTime(clamp(position.value, 0, duration.value - 0.001))
  const next = ordered.value.find(({ cue: c }) => c.at > at && (voice ? voices.has(c.kind) : usesHands(c.kind)))
  const end = roundTime(Math.min(at + 0.4, next?.cue.at ?? duration.value, duration.value))
  const line = sheet.value.lines.findLast(l => l.at <= at) ?? sheet.value.lines[0]
  const kind = voice ? 'reply' : 'tap'
  const id = 'added:' + crypto.randomUUID()
  const before = rows.value
  rows.value = [...before, { id, cue: { kind, at, end, line: line.at, label: voice ? '' : kindName(kind) } }]
  choose(id)
  reveal(at)
  record(before)
}
function removeCue() {
  if (!selected.value || saving.value) return
  const before = rows.value
  rows.value = before.filter(r => r.id !== selectedId.value)
  selectedId.value = ''
  record(before)
}
const canAddHit = computed(() => {
  const c = selected.value?.cue
  const at = roundTime(position.value)
  return Boolean(c && !interval.value && at >= c.at && at < c.end && !c.hits?.includes(at))
})
function addHit() {
  const c = selected.value?.cue
  if (!c || !canAddHit.value) return
  const at = roundTime(position.value)
  const hits = [...(c.hits ?? []), at].sort((a, b) => a - b)
  patch({ hits, label: countLabel(c, hits) })
  target.value = hits.indexOf(at)
}
function removeHit() {
  const c = selected.value?.cue, i = target.value
  if (!c?.hits || typeof i !== 'number' || i === 0 && !voices.has(c.kind)) return
  const hits = c.hits.filter((_, index) => index !== i)
  patch({ hits: hits.length ? hits : undefined, label: countLabel(c, hits) })
  target.value = 'whole'
}

let drag: { pointer: number; x: number; width: number; span: number; before: Row[]; row: Row; part: Target; moved: boolean } | undefined
function dragStart(e: PointerEvent, row: Row, part: Target) {
  if (e.button !== 0 || saving.value || !chart.value) return
  choose(row.id, part)
  e.preventDefault()
  chart.value.setPointerCapture(e.pointerId)
  drag = { pointer: e.pointerId, x: e.clientX, width: chart.value.clientWidth, span: span.value, before: rows.value, row, part, moved: false }
}
function dragMove(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.pointer) return
  const dx = e.clientX - drag.x
  if (!drag.moved && Math.abs(dx) < 3) return
  drag.moved = true
  const { row, part } = drag
  replace(row.id, relative(row.cue, part, targetTime(row.cue, part) + dx / drag.width * drag.span))
}
function dragStop(e: PointerEvent, cancel = false) {
  if (!drag || e.pointerId !== drag.pointer) return
  const { before, moved } = drag
  drag = undefined
  if (cancel) rows.value = before
  else if (moved) record(before)
}
async function save() {
  if (!sheet.value || !dirty.value || saving.value || issues.value.length || drag) return
  saving.value = true
  changed()
  const snapshot = sheet.value
  const edited = rows.value
  try {
    const { revision, review } = await request<Pick<SheetData, 'revision' | 'review'>>(base + '/' + snapshot.id, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rows: edited, note: note.value, specialNote: specialNote.value, revision: snapshot.revision }),
    })
    sheet.value = { ...snapshot, revision, review }
    specialNote.value = review.specialNote ?? ''
    savedRows.value = edited
    note.value = ''
    notice.value = words.saved
  } catch (e) {
    const err = e as Error & { issues?: Issue[] }
    saveError.value = err.message
    remoteIssues.value = err.issues ?? []
  } finally { saving.value = false }
}
function revealIssue(issue: Issue) {
  const row = rows.value.find(r => r.id === issue.id)
  if (row) { choose(row.id); jump(row.cue.at) }
}
function hotkey(e: KeyboardEvent) {
  if (e.key === 'Escape' && pendingTrack.value) { pendingTrack.value = ''; return }
  if (pendingTrack.value || !sheet.value || e.defaultPrevented || e.isComposing) return
  const element = e.target as HTMLElement
  if (element?.closest('input, select, [contenteditable]')) return
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault()
    void save()
    return
  }
  if (element?.closest('textarea, summary, a')) return
  let action: (() => void) | undefined
  if (e.ctrlKey || e.metaKey) {
    if (e.key.toLowerCase() === 'z') action = e.shiftKey ? redo : undo
    if (e.key.toLowerCase() === 'y') action = redo
  } else if (!e.altKey) {
    if (e.code === 'Space' && !(e.target as HTMLElement)?.closest('button')) action = toggle
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') action = () => nudge(e.key === 'ArrowLeft' ? -1 : 1, e.shiftKey ? step.value * 10 : step.value)
    if (e.key === '[') action = () => setLoopPoint('a')
    if (e.key === ']') action = () => setLoopPoint('b')
  }
  if (action) { e.preventDefault(); action() }
}
function unload(e: BeforeUnloadEvent) { if (dirty.value) { e.preventDefault(); e.returnValue = true } }
watch(position, t => { if (follow.value && !drag) reveal(t) })
onMounted(() => {
  void init()
  window.addEventListener('keydown', hotkey)
  window.addEventListener('beforeunload', unload)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', hotkey)
  window.removeEventListener('beforeunload', unload)
})
</script>

<template>
  <header class="topbar">
    <div class="brand"><span class="brand-icon"><Glyph name="logo" :size="22" /></span><span>SekaiCaller<small>{{ words.workspace }}</small></span></div>
    <div class="top-actions">
      <span v-if="sheet" class="status" :class="{ unsaved: dirty }" :title="dirty ? words.dirty : words.clean" role="status">{{ saving ? words.saving : dirty ? words.dirty : words.clean }}</span>
      <div class="history">
        <button class="icon-button" :disabled="!past.length || saving" :title="words.undo" :aria-label="words.undo" @click="undo"><Glyph name="undo" /></button>
        <button class="icon-button" :disabled="!future.length || saving" :title="words.redo" :aria-label="words.redo" @click="redo"><Glyph name="redo" /></button>
      </div>
      <button class="primary" :disabled="!dirty || saving || !!issues.length" @click="save"><Glyph name="save" />{{ words.save }}</button>
    </div>
  </header>

  <main>
    <div class="page-heading"><h1>{{ words.title }}</h1><p>{{ words.intro }}</p></div>
    <section v-if="loading || loadError || !sheet" class="panel waiting">
      <template v-if="loading">{{ words.loading }}</template>
      <template v-else><p>{{ words.loadFailed }}：{{ loadError }}</p><button @click="init">{{ words.retry }}</button></template>
    </section>
    <template v-else>
      <section class="panel transport" :aria-label="words.recording">
        <div class="record">
          <img :src="base + '/' + sheet.id + '/cover'" alt="" width="50" height="50" />
          <label class="track-name"><span>{{ words.recording }} · {{ sheet.id }}</span>
            <select :value="sheet.id" :aria-label="words.track" :disabled="saving" @change="switchTrack">
              <option v-for="track in catalog?.tracks" :key="track.id" :value="track.id">{{ track.title }}</option>
            </select>
          </label>
        </div>
        <div class="transport-buttons">
          <button class="icon-button" :title="words.back" :aria-label="words.back" @click="jump(position - 2)"><Glyph name="back" /></button>
          <button class="play-button" :title="playing ? words.pause : words.play" :aria-label="playing ? words.pause : words.play" @click="toggle"><Glyph :name="playing ? 'pause' : 'play'" :size="23" /></button>
          <button class="icon-button" :title="words.forward" :aria-label="words.forward" @click="jump(position + 2)"><Glyph name="forward" /></button>
          <div class="clock"><strong>{{ clock(position) }}</strong><span>/ {{ clock(duration, 0) }}</span></div>
        </div>
        <div class="transport-options">
          <select v-model.number="rate" :aria-label="words.speed" :title="words.speed">
            <option v-for="speed in [0.5, 0.65, 0.75, 0.85, 1, 1.15, 1.25]" :key="speed" :value="speed">{{ speed }}×</option>
          </select>
          <label class="volume" :title="words.volume"><Glyph name="volume" /><input v-model.number="volume" type="range" min="0" max="1" step="0.01" :aria-label="words.volume" /></label>
          <button :aria-pressed="clicks" @click="toggleClicks"><Glyph name="waveform" :size="15" />{{ words.clicks }}</button>
        </div>
      </section>

      <section class="panel timeline">
        <div class="overview">
          <div class="overview-head"><h2>{{ words.overview }}</h2><span v-if="currentSection">{{ currentSection.name }}</span><span v-if="waveError">{{ words.waveError }}</span></div>
          <div class="overview-plot" @pointerdown="seekPointer($event, true)">
            <Waveform :peaks="peaks" :duration="duration" :start="0" :span="duration" color="#596585" />
            <span v-if="loopValid" class="overview-loop" :style="blockStyle(loop.a!, loop.b!, 0, duration)"></span>
            <span class="viewport" :style="blockStyle(start, finish, 0, duration)"></span>
            <span v-for="s in sheet.sections" :key="s.at" class="section-mark" :title="s.name" :style="{ left: pct(s.at, 0, duration) }"></span>
            <span class="overview-headline" :style="{ left: pct(position, 0, duration) }"></span>
          </div>
          <input class="sr-only overview-slider" type="range" min="0" :max="duration" step="0.001" :value="position" :aria-label="words.overview" @input="jump(Number(val($event)))" />
          <div class="overview-times"><span>00:00</span><span>{{ clock(duration, 0) }}</span></div>
        </div>

        <div class="timeline-tools">
          <div class="tool-title"><h2>{{ words.timeline }}</h2><span>{{ clock(start, 1) }} – {{ clock(finish, 1) }}</span></div>
          <div class="tool-options">
            <div class="segmented" :aria-label="words.zoom">
              <button v-for="z in zoomValues" :key="z" :aria-pressed="zoom === z" @click="changeZoom(z)">{{ z }}s</button>
            </div>
            <button class="follow" :aria-pressed="follow" @click="follow = !follow; if (follow) reveal(position)"><Glyph name="target" :size="16" />{{ words.follow }}</button>
            <select :key="sheet.id" :aria-label="words.section" :value="currentSection?.at ?? ''" @change="jump(Number(val($event)))">
              <option value="">{{ words.section }}</option>
              <option v-for="section in sheet.sections" :key="section.at" :value="section.at">{{ section.name }}</option>
            </select>
          </div>
        </div>
        <div class="board">
          <div class="lane-labels" aria-hidden="true">
            <div class="wave-label"><Glyph name="waveform" :size="18" /></div>
            <div class="hand"><Glyph name="hand" :size="17" />{{ words.hand }}</div>
            <div class="voice"><Glyph name="voice" :size="17" />{{ words.voice }}</div>
          </div>
          <div ref="chart" class="chart" @pointermove="dragMove" @pointerup="dragStop($event)" @pointercancel="dragStop($event, true)" @lostpointercapture="dragStop($event, true)">
            <div v-if="loopValid && loop.b! > start && loop.a! < finish" class="loop-fill" :class="{ enabled: loop.enabled }" :style="blockStyle(loop.a!, loop.b!)"></div>
            <div v-for="t in ticks" :key="t" class="tick" :class="{ right: t > finish - span * 0.045 }" :style="{ left: pct(t) }"><span>{{ clock(t, zoom <= 4 ? 1 : 0) }}</span></div>
            <div class="ruler" @pointerdown="seekPointer($event)"><Waveform :peaks="peaks" :duration="duration" :start="start" :span="span" color="#576582" /></div>
            <div v-for="lane in lanes" :key="lane.key" class="lane" :class="lane.key" :aria-label="lane.name" @pointerdown.self="seekPointer($event)">
              <div v-for="row in lane.rows" :key="row.id" class="cue" :class="{ selected: selectedId === row.id, invalid: issueIds.has(row.id) }" :style="blockStyle(row.cue.at, row.cue.end)">
                <button class="cue-body" :title="cueLabel(row.cue)" :aria-label="cueLabel(row.cue)" :aria-pressed="selectedId === row.id" :data-cue="row.id"
                  @pointerdown.stop="dragStart($event, row, 'whole')" @click.stop="choose(row.id)">
                  <span>{{ cueDescription(row.cue) }}</span>
                </button>
              </div>
              <template v-if="selected && lane.rows.some(row => row.id === selectedId)">
                <button v-for="part in (['at', 'end'] as const).filter(p => onScreen(selected!.cue[p]))" :key="part"
                  class="handle" :class="[part, { aimed: target === part }]" :style="{ left: pct(selected.cue[part]) }"
                  :title="words[part] + ' ' + clock(selected.cue[part])" :aria-label="words[part]"
                  @pointerdown.stop="dragStart($event, selected, part)" @click.stop="choose(selectedId, part)"></button>
              </template>
              <template v-for="row in lane.rows" :key="'points:' + row.id">
                <template v-for="(at, i) in cuePoints(row.cue)" :key="i">
                  <button v-if="onScreen(at)" class="hit" :class="[{ selected: selectedId === row.id, aimed: selectedId === row.id && target === i }, row.cue.kind === 'ppph' && ppphWord(i)]"
                    :title="words.hits + ' ' + pointLabel(row.cue, i) + ' · ' + clock(at)" :aria-label="cueDescription(row.cue) + ' · ' + words.hits + ' ' + pointLabel(row.cue, i)"
                    :tabindex="selectedId === row.id ? 0 : -1" :style="{ left: pct(at) }"
                    @pointerdown.stop="dragStart($event, row, row.cue.hits ? i : 'at')" @click.stop="choose(row.id, row.cue.hits ? i : 'at')"></button>
                </template>
              </template>
            </div>
            <div v-if="onScreen(position)" class="playhead" :style="{ left: pct(position) }"></div>
          </div>
        </div>
        <div class="timeline-footer">
          <div class="loop-controls">
            <button :aria-pressed="loop.enabled" :disabled="!loopValid" @click="toggleLoop"><Glyph name="loop" :size="16" />{{ words.loop }}</button>
            <button class="loop-point" @click="setLoopPoint('a')"><strong>{{ words.setA }}</strong><span v-if="loop.a !== null">{{ clock(loop.a) }}</span></button>
            <button class="loop-point" @click="setLoopPoint('b')"><strong>{{ words.setB }}</strong><span v-if="loop.b !== null">{{ clock(loop.b) }}</span></button>
            <button class="icon-button" :disabled="loop.a === null && loop.b === null" :aria-label="words.clearLoop" :title="words.clearLoop" @click="loop = { a: null, b: null, enabled: false }"><Glyph name="close" :size="16" /></button>
          </div>
          <div class="add-controls">
            <button class="hand" :disabled="saving" @click="addCue(false)"><Glyph name="plus" :size="15" />{{ words.addHand }}</button>
            <button class="voice" :disabled="saving" @click="addCue(true)"><Glyph name="plus" :size="15" />{{ words.addVoice }}</button>
          </div>
        </div>
      </section>

      <p v-if="audioError" class="notice warning" role="status">
        {{ audioError }} <button @click="load(base + '/' + sheet.id + '/audio')">{{ words.retry }}</button>
      </p>
      <p v-if="notice || saveError" class="notice" :class="{ warning: saveError }" role="status">{{ saveError || notice }}</p>
      <section v-if="activeIssues.length" class="panel issues" role="status">
        <strong>{{ words.fixIssues }}</strong>
        <button v-for="(issue, i) in activeIssues.slice(0, 6)" :key="i" @click="revealIssue(issue)">{{ issue.id ? clock(rows.find(r => r.id === issue.id)?.cue.at ?? 0) + ' · ' : '' }}{{ issue.message }}</button>
        <span v-if="activeIssues.length > 6">+{{ activeIssues.length - 6 }}</span>
      </section>

      <div class="lower">
        <section class="panel inspector">
          <header class="panel-header"><h2>{{ words.cueTitle }}</h2><span v-if="selected" class="lane-tag" :class="voices.has(selected.cue.kind) ? 'voice' : 'hand'">{{ voices.has(selected.cue.kind) ? words.voice : words.hand }}</span></header>
          <template v-if="selected">
            <div class="cue-fields">
              <label><span>{{ words.kind }}</span><select :value="selected.cue.kind" :disabled="saving" @change="setKind(val($event))"><option v-for="[kind, name] in actionKinds" :key="kind" :value="kind">{{ name[0] }}</option></select></label>
              <label><span>{{ words.label }}</span><input :key="selected.id" :value="selected.cue.label" :placeholder="words.labelPlaceholder" maxlength="500" :disabled="saving" @change="patch({ label: val($event) })" @keydown.enter="($event.target as HTMLInputElement).blur()" /></label>
              <label class="anchor"><span>{{ words.anchor }}</span><select :value="selected.cue.line" :disabled="saving" @change="patch({ line: Number(val($event)) })"><option v-for="l in sheet.lines" :key="l.at" :value="l.at">{{ clock(l.at, 1) }} · {{ l.text }}</option></select></label>
            </div>
            <div class="cue-actions">
              <button @click="jump(selected.cue.at)"><Glyph name="target" :size="15" />{{ words.jumpCue }}</button>
              <button @click="audition"><Glyph name="loop" :size="15" />{{ words.audition }}</button>
              <button class="danger" :disabled="saving" @click="removeCue"><Glyph name="remove" :size="16" />{{ words.remove }}</button>
            </div>
          </template>
          <div v-else class="empty"><Glyph name="target" :size="27" /><p>{{ words.noCue }}</p><small>{{ words.dragHelp }}</small></div>
        </section>

        <section class="panel inspector points">
          <header class="panel-header"><h2>{{ interval ? words.interval : words.hits }}</h2><span v-if="selected?.cue.hits?.length" class="counter">{{ selected.cue.hits.length }}</span></header>
          <template v-if="selected">
            <div class="timing">
              <button :aria-pressed="target === 'whole'" @click="target = 'whole'">{{ words.whole }}</button>
              <label v-for="part in (['at', 'end'] as const)" :key="part" :class="{ aimed: target === part }"><span>{{ words[part] }}</span>
                <input :key="selected.id" type="number" step="0.001" :value="sec(selected.cue[part])" :disabled="saving" @focus="target = part" @change="timeInput($event, part)" @keydown.enter="($event.target as HTMLInputElement).blur()" />
              </label>
            </div>
            <p v-if="selected.cue.kind === 'ppph'" class="muted">{{ words.ppphHint }}</p>
            <div v-if="selected.cue.hits?.length" class="hit-list" :class="{ ppph: selected.cue.kind === 'ppph' }">
              <label v-for="(hit, i) in selected.cue.hits" :key="selected.id + ':' + i" :class="{ aimed: target === i }"><span>{{ pointLabel(selected.cue, i) }}</span>
                <input type="number" step="0.001" :value="sec(hit)" :disabled="saving" :aria-label="words.hits + ' ' + pointLabel(selected.cue, i)" @focus="target = i" @change="timeInput($event, i)" @keydown.enter="($event.target as HTMLInputElement).blur()" />
              </label>
            </div>
            <p v-else class="muted">{{ interval ? words.intervalHint : words.noHits }}</p>
            <div class="nudge">
              <select v-model.number="step" :aria-label="words.step" :title="words.step"><option v-for="ms in [1, 10, 25, 50, 100]" :key="ms" :value="ms">{{ ms }} ms</option></select>
              <button :disabled="saving" :aria-label="'−' + step + ' ms'" @click="nudge(-1)">−</button>
              <button :disabled="saving" :aria-label="'+' + step + ' ms'" @click="nudge(1)">+</button>
              <button :disabled="saving" @click="moveTo(target, position)">{{ words.usePlayhead }}</button>
            </div>
            <div v-if="!interval" class="cue-actions">
              <button :disabled="saving || !canAddHit" :title="canAddHit ? words.addHit : words.hitUnavailable" @click="addHit"><Glyph name="plus" :size="15" />{{ words.addHit }}</button>
              <button v-if="typeof target === 'number' && (target !== 0 || voices.has(selected.cue.kind))" :disabled="saving" @click="removeHit">{{ words.removeHit }}</button>
            </div>
          </template>
          <div v-else class="empty"><Glyph name="waveform" :size="27" /><p>{{ words.dragHelp }}</p></div>
        </section>

        <section class="panel inspector lyrics">
          <header class="panel-header"><h2>{{ words.lyrics }}</h2><span v-if="currentTrack" class="song-badge">{{ currentTrack.title }}</span></header>
          <div class="lyric-list">
            <button v-for="line in nearbyLines" :key="line.at" :class="{ live: sheet.lines[currentLine] === line, anchor: selected?.cue.line === line.at }" @click="jump(line.at)">
              <time>{{ clock(line.at, 1) }}</time><span>{{ line.text }}</span>
            </button>
          </div>
        </section>
      </div>
      <footer class="footer">
        <small>{{ words.shortcuts }}</small>
        <input v-model="note" :disabled="saving" :aria-label="words.notes" :placeholder="words.notes" :title="words.notesHint" maxlength="240" />
      </footer>
      <TrackRecords v-model="specialNote" :references="sheet.references" :review="sheet.review" :saving="saving"
        @update:model-value="changed" @jump="jump" />
    </template>
  </main>
  <div v-if="pendingTrack" class="overlay" @click.self="pendingTrack = ''">
    <section class="panel dialog" role="alertdialog" aria-modal="true" aria-labelledby="discard-title">
      <h2 id="discard-title">{{ words.leaveTrack }}</h2><p>{{ words.leaveDetails }}</p>
      <div><button @click="pendingTrack = ''">{{ words.keepEditing }}</button><button class="danger" @click="discard">{{ words.discard }}</button></div>
    </section>
  </div>
</template>
