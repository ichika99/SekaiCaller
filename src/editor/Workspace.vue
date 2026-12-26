<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import type { Cue, Line, Section } from '../types'
import words from '../../source/locales/editor/zh-CN.json'
import Glyph from './Glyph.vue'
import EditHistory from './EditHistory.vue'
import JumpFill from './JumpFill.vue'
import SeekWave from './SeekWave.vue'
import TrackPicker from './TrackPicker.vue'
import type { EditorTrack } from './track-search.mjs'
import SheetNavigator from './SheetNavigator.vue'
import PlayClock from './PlayClock.vue'
import TrackRecords from './TrackRecords.vue'
import type { References, Review } from './records'
import { alertLabel, cuePoints, isIntervalKind, moveCue, pasteCue, ppphLabel, ppphRounds, ppphWord, sheetIssues, singCueForLine, usesHands, vocalKinds } from './sheet-rules.mjs'
import { clamp, clock, roundTime, useAudio, type Loop } from './useAudio'
import { useEditHistory, type Row } from './useEditHistory'
import { useTheme } from './theme'

type SheetData = {
  id: string; duration: number; revision: string; lines: Line[]; sections: Section[]; rows: Row[]
  references: References; review: Review
}
type Catalog = { tracks: EditorTrack[]; defaultId: string; calls: Record<string, [string, string]> }
type Target = 'whole' | 'at' | 'end' | number
type Issue = { id?: string; message: string }
const voices = new Set(vocalKinds)
const base = '/__editor/tracks'
const { light, toggleTheme } = useTheme()
const themeLabel = computed(() => light.value ? words.darkTheme : words.lightTheme)
const modifier = /Mac/.test(navigator.platform) ? '⌘' : 'Ctrl+'
const catalog = shallowRef<Catalog>()
const sheet = shallowRef<SheetData>()
const rows = shallowRef<Row[]>([]), savedRows = shallowRef<Row[]>([])
const copiedCue = shallowRef<Cue>()
const feedback = ref('')
let feedbackTimer: number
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
const hitList = ref<HTMLElement>()
const picker = ref<InstanceType<typeof TrackPicker>>()
const confirmSwitch = ref<HTMLDialogElement>()
const scrubbing = ref(false)
const lastVolume = ref(volume.value)
const selected = computed(() => rows.value.find(r => r.id === selectedId.value))
const interval = computed(() => !!selected.value && isIntervalKind(selected.value.cue.kind))
const loading = ref(true), loadError = ref(''), saving = ref(false), note = ref(''), notice = ref(''), saveError = ref(''), pendingTrack = ref('')
const pendingTitle = computed(() => catalog.value?.tracks.find(t => t.id === pendingTrack.value)?.title ?? '')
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
const singByLine = computed(() => {
  const lines = sheet.value?.lines ?? []
  return new Map(lines.map((line, i) => [line.at, singCueForLine(lines, i, duration.value)]))
})
const currentSing = computed(() => {
  const line = sheet.value?.lines[currentLine.value]
  return line && position.value < duration.value ? singByLine.value.get(line.at) : undefined
})
const existingSing = computed(() => currentSing.value && ordered.value.find(({ cue }) =>
  cue.kind === 'sing' && cue.line === currentSing.value?.line))
const currentSection = computed(() => sheet.value?.sections.findLast(s => s.at <= position.value))
const lyricByTime = computed(() => new Map(sheet.value?.lines.map(line => [line.at, line.text])))
const windowLines = computed(() => {
  const lines = sheet.value?.lines ?? []
  return lines.map((line, i) => ({ ...line, end: lines[i + 1]?.at ?? duration.value }))
    .filter(l => l.at < finish.value && l.end > start.value)
})
const selectedIndex = computed(() => ordered.value.findIndex(r => r.id === selectedId.value))
const nearbyIndex = computed(() => {
  const i = ordered.value.findIndex(r => r.cue.end > position.value)
  return i < 0 ? ordered.value.length : i
})
const nearby = computed(() => {
  const i = Math.max(0, Math.min(nearbyIndex.value - 1, ordered.value.length - 7))
  return ordered.value.slice(i, i + 7)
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
const history = useEditHistory(rows, specialNote, kindName)
const { states, cursor, saved } = history
const sec = (n: number) => n.toFixed(3)

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init)
  const data = await response.json()
  if (!response.ok) throw Object.assign(new Error(data.error ?? words.saveFailed), { issues: data.issues })
  return data
}
async function openTrack(id: string) {
  if (playing.value) toggle()
  loading.value = true
  loadError.value = ''
  try {
    const data = await request<SheetData>(base + '/' + id)
    sheet.value = data
    specialNote.value = data.review.specialNote ?? ''
    savedRows.value = rows.value = data.rows
    history.reset()
    copiedCue.value = undefined
    feedback.value = ''
    selectedId.value = ''
    target.value = 'whole'
    note.value = notice.value = saveError.value = ''
    remoteIssues.value = []
    loop.value = { a: null, b: null, enabled: false }
    start.value = 0
    scrubbing.value = false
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
async function switchTrack(id: string) {
  if (id === sheet.value?.id || saving.value || loading.value || drag) return
  if (dirty.value) {
    pendingTrack.value = id
    await nextTick()
    confirmSwitch.value?.showModal()
  } else void openTrack(id)
}
async function finishSwitch(saveFirst: boolean) {
  const id = pendingTrack.value
  if (!id || saving.value) return
  if (saveFirst) {
    await save()
    if (dirty.value) return
  }
  confirmSwitch.value?.close()
  pendingTrack.value = ''
  void openTrack(id)
}
function toggleMute() {
  if (volume.value === 0) volume.value = lastVolume.value
  else {
    lastVolume.value = volume.value
    volume.value = 0
  }
}
function loadLane(a: number) {
  start.value = clamp(a, 0, Math.max(0, duration.value - span.value))
}
function reveal(t: number) {
  if (t < start.value || t >= finish.value) loadLane(t - span.value * 0.23)
}
function jump(t: number, local = false) {
  if (notice.value === words.alignError) notice.value = ''
  const { a, b, enabled } = loop.value
  if (enabled && a !== null && b !== null && (t < a || t >= b)) loop.value = { ...loop.value, enabled: false }
  seek(t)
  if (!local) reveal(position.value)
}
function changeZoom(value: number) {
  const center = onScreen(position.value) ? position.value : start.value + span.value / 2
  zoom.value = value
  loadLane(center - span.value * 0.45)
}
function panTo(a: number) {
  follow.value = false
  loadLane(a)
}
function browse(direction: number) {
  panTo(start.value + direction * span.value * 0.8)
}
function seekLane(e: PointerEvent) {
  if (e.button !== 0 || !chart.value) return
  const r = chart.value.getBoundingClientRect()
  jump(start.value + clamp((e.clientX - r.left) / r.width, 0, 1) * span.value)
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
function locate(id?: string) {
  if (!id || drag) return
  choose(id)
  if (selected.value) {
    const at = selected.value.cue.at
    jump(at)
    loadLane(at - span.value * 0.18)
  }
}
function adjacent(direction: number) {
  const index = selected.value ? selectedIndex.value + direction : nearbyIndex.value + (direction < 0 ? -1 : 0)
  locate(ordered.value[index]?.id)
}
function changed() { notice.value = saveError.value = ''; remoteIssues.value = [] }
function record(id?: string, action?: string) {
  if (history.record(id, action)) changed()
}
function replace(id: string, cue: Cue) {
  rows.value = rows.value.map(row => row.id === id ? { id, cue } : row)
}
function patch(part: Partial<Cue>, action?: string) {
  const row = selected.value
  if (!row || saving.value) return
  replace(row.id, { ...row.cue, ...part })
  record(row.id, action)
}
function restore(index: number) {
  if (!states.value[index] || index === cursor.value || saving.value || loading.value || drag) return
  const id = history.restore(index)
  if (id && id !== selectedId.value) choose(id)
  if (!selected.value) choose('')
  if (typeof target.value === 'number' && target.value >= (selected.value?.cue.hits?.length ?? 0)) target.value = 'whole'
  feedback.value = ''
  changed()
}
function countLabel(c: Cue, hits: number[]) {
  if (c.kind === 'ppph') return ppphLabel(hits.length)
  return voices.has(c.kind) ? c.label : c.label.replace(/ ×\d+$/, '') + (hits.length > 1 ? ' ×' + hits.length : '')
}
function relative(c: Cue, part: Target, time: number): Cue {
  if (part === 'whole') {
    return moveCue(c, clamp(time, 0, duration.value - c.end + c.at))
  }
  const hits = c.hits ? [...c.hits] : undefined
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
  replace(row.id, relative(row.cue, part, time))
  record(row.id)
}
function align(part: Target) {
  const row = selected.value
  if (!row || saving.value) return
  const time = roundTime(position.value)
  const cue = relative(row.cue, part, time)
  if (targetTime(cue, part) !== time) {
    notice.value = words.alignError
    return
  }
  target.value = part
  notice.value = ''
  patch(cue)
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
function applySing(line: number) {
  const cue = singByLine.value.get(line)
  if (!cue || saving.value) return
  target.value = 'whole'
  patch({ ...cue, hits: undefined })
  reveal(cue.at)
}
function setAnchor(line: number) {
  if (selected.value?.cue.kind === 'sing') applySing(line)
  else patch({ line })
}
function setKind(kind: string) {
  const c = selected.value?.cue
  if (!c || c.kind === kind) return
  if (kind === 'sing') return applySing(c.line)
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
function insertCue(cue: Cue, action?: string) {
  const id = 'added:' + crypto.randomUUID()
  rows.value = [...rows.value, { id, cue }]
  choose(id)
  reveal(cue.at)
  record(id, action)
}
function flash(message: string) {
  feedback.value = message
  clearTimeout(feedbackTimer)
  feedbackTimer = window.setTimeout(() => { feedback.value = '' }, 2300)
}
function copySelection() {
  if (!selected.value || drag) return
  // 行与落点按不可变数据编辑，后续改动不会影响这份副本。
  copiedCue.value = selected.value.cue
  flash(words.copied + ' · ' + cueLabel(copiedCue.value))
}
function pasteSelection() {
  if (!sheet.value || !copiedCue.value || saving.value || drag) return
  const cue = pasteCue(copiedCue.value, position.value, sheet.value.lines, duration.value)
  if (!cue) return flash(words.pasteOverflow)
  insertCue(cue, words.paste)
  flash(words.pasted + ' · ' + cueLabel(cue))
}
function addCue(kind: 'tap' | 'reply' | 'sing') {
  if (!sheet.value || saving.value) return
  if (kind === 'sing') {
    if (existingSing.value) locate(existingSing.value.id)
    else if (currentSing.value) insertCue(currentSing.value)
    return
  }
  const voice = kind === 'reply'
  const at = roundTime(clamp(position.value, 0, duration.value - 0.001))
  const next = ordered.value.find(({ cue: c }) => c.at > at && (voice ? voices.has(c.kind) : usesHands(c.kind)))
  const end = roundTime(Math.min(at + 0.4, next?.cue.at ?? duration.value, duration.value))
  const line = sheet.value.lines.findLast(l => l.at <= at) ?? sheet.value.lines[0]
  insertCue({ kind, at, end, line: line.at, label: voice ? '' : kindName(kind) })
}
function removeCue() {
  if (!selected.value || saving.value) return
  const id = selectedId.value
  rows.value = rows.value.filter(r => r.id !== id)
  choose('')
  record(id)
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
function applyJumpHits(hits: number[]) {
  const c = selected.value?.cue
  if (c?.kind !== 'jump' || saving.value || drag) return
  target.value = 'whole'
  patch({ hits, label: countLabel(c, hits) }, words.fillHits)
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
  // 拖动会阻止默认移焦，先提交输入框里的文字和时间。
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  row = rows.value.find(r => r.id === row.id) ?? row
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
  const { before, moved, row } = drag
  drag = undefined
  if (cancel) rows.value = before
  else if (moved) record(row.id)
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
    saved.value = cursor.value
    note.value = ''
    notice.value = words.saved
  } catch (e) {
    const err = e as Error & { issues?: Issue[] }
    saveError.value = err.message
    remoteIssues.value = err.issues ?? []
  } finally { saving.value = false }
}
function hotkey(e: KeyboardEvent) {
  if (pendingTrack.value || loading.value || e.defaultPrevented || e.isComposing || drag) return
  const element = e.target as HTMLElement
  const key = e.key.toLowerCase()
  if ((e.ctrlKey || e.metaKey) && (key === 's' || key === 'k')) {
    e.preventDefault()
    if (element?.matches('input, select, textarea')) element.blur()
    if (key === 'k') void picker.value?.show()
    else void save()
    return
  }
  if (!sheet.value || element?.closest('input, select, [contenteditable], textarea, summary, a')) return
  let action: (() => void) | undefined
  if (e.ctrlKey || e.metaKey) {
    if (key === 'z') action = () => restore(cursor.value + (e.shiftKey ? 1 : -1))
    if (key === 'y') action = () => restore(cursor.value + 1)
    if (!e.altKey && !e.shiftKey && !e.repeat) {
      if (key === 'c' && selected.value && !window.getSelection()?.toString()) action = copySelection
      if (key === 'v' && copiedCue.value && !saving.value) action = pasteSelection
    }
  } else if (!e.altKey) {
    if (e.code === 'Space' && !element?.closest('button')) action = toggle
    if (e.key === 'Escape' && !document.querySelector('#edit-history:popover-open')) action = () => choose('')
    if (e.key === ',' || e.key === '.') action = () => adjacent(e.key === ',' ? -1 : 1)
    if (selected.value && (key === 'i' || key === 'o')) action = () => align(key === 'i' ? 'at' : 'end')
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') action = () => nudge(e.key === 'ArrowLeft' ? -1 : 1, e.shiftKey ? step.value * 10 : step.value)
    if (e.key === '[') action = () => setLoopPoint('a')
    if (e.key === ']') action = () => setLoopPoint('b')
  }
  if (action) { e.preventDefault(); action() }
}
// 鼠标点过的按钮不应在下一次按空格时再次执行。保留 Tab 导航的焦点。
function releaseButton(e: MouseEvent) {
  if (e.detail && document.activeElement instanceof HTMLButtonElement && document.activeElement.contains(e.target as Node)) {
    document.activeElement.blur()
  }
}
function unload(e: BeforeUnloadEvent) { if (dirty.value) { e.preventDefault(); e.returnValue = true } }
watch(position, t => { if (follow.value && !drag && !scrubbing.value) reveal(t) })
function revealHit() {
  const list = hitList.value
  if (!list) return
  if (typeof target.value !== 'number') { list.scrollTop = 0; return }
  const item = list.children[target.value] as HTMLElement | undefined
  if (!item) return
  if (item.offsetTop < list.scrollTop) list.scrollTop = item.offsetTop
  else if (item.offsetTop + item.offsetHeight > list.scrollTop + list.clientHeight) {
    list.scrollTop = item.offsetTop + item.offsetHeight - list.clientHeight
  }
}
watch([selectedId, target], revealHit, { flush: 'post' })
onMounted(() => {
  void init()
  window.addEventListener('resize', revealHit)
  window.addEventListener('keydown', hotkey)
  window.addEventListener('beforeunload', unload)
})
onBeforeUnmount(() => {
  clearTimeout(feedbackTimer)
  window.removeEventListener('resize', revealHit)
  window.removeEventListener('keydown', hotkey)
  window.removeEventListener('beforeunload', unload)
})
</script>

<template>
  <header class="topbar" @click="releaseButton">
    <div class="brand"><span class="brand-icon"><Glyph name="logo" :size="23" /></span>SekaiCaller<h1>{{ words.title }}</h1></div>
    <TrackPicker v-if="catalog" ref="picker" :tracks="catalog.tracks" :current="sheet?.id"
      :disabled="loading || saving" @select="switchTrack" />
    <div class="top-actions">
      <span v-if="sheet" class="status" :class="{ unsaved: dirty }" role="status">{{ saving ? words.saving : dirty ? words.dirty : notice === words.saved ? words.saved : words.clean }}</span>
      <button class="icon-button theme-button" :title="themeLabel" :aria-label="themeLabel" @click="toggleTheme"><Glyph :name="light ? 'moon' : 'sun'" /></button>
      <EditHistory :steps="states" :cursor="cursor" :saved="saved" :disabled="saving || loading || !sheet" @restore="restore" />
      <button class="primary" :disabled="!dirty || saving || loading || !!issues.length" :title="words.save + ' (Ctrl+S)'" @click="save"><Glyph name="save" />{{ words.save }}</button>
    </div>
  </header>

  <main @click="releaseButton">
    <section v-if="loading || !sheet || !catalog" class="panel waiting">
      <template v-if="loading">{{ words.loading }}</template>
      <template v-else><p>{{ words.loadFailed }}：{{ loadError }}</p><button @click="init">{{ words.retry }}</button></template>
    </section>
    <template v-else>
      <p v-if="loadError" class="notice warning" role="alert">{{ words.loadFailed }} · {{ loadError }}</p>
      <section class="panel transport" :aria-label="words.recording">
        <button class="record" :aria-label="words.track + ' · ' + currentTrack?.title" :title="currentTrack?.title" :disabled="saving" @click="picker?.show()">
          <img :src="base + '/' + sheet.id + '/cover'" alt="" width="50" height="50" />
          <span class="track-name">
            <strong>{{ currentTrack?.title }}</strong>
            <span>{{ sheet.id }} · {{ currentTrack?.artist }} · {{ currentTrack?.units.join(' / ') }}</span>
          </span>
          <Glyph name="down" :size="16" />
        </button>
        <div class="transport-buttons">
          <button class="icon-button" :title="words.back" :aria-label="words.back" @click="jump(position - 2)"><Glyph name="back" /></button>
          <button class="play-button" :title="playing ? words.pause : words.play" :aria-label="playing ? words.pause : words.play" @click="toggle"><Glyph :name="playing ? 'pause' : 'play'" :size="23" /></button>
          <button class="icon-button" :title="words.forward" :aria-label="words.forward" @click="jump(position + 2)"><Glyph name="forward" /></button>
          <PlayClock :position="position" :duration="duration" @jump="jump" />
        </div>
        <div class="transport-options">
          <select v-model.number="rate" :aria-label="words.speed" :title="words.speed">
            <option v-for="speed in [0.5, 0.65, 0.75, 0.85, 1, 1.15, 1.25]" :key="speed" :value="speed">{{ speed }}×</option>
          </select>
          <div class="volume">
            <button class="icon-button" :aria-label="volume ? words.mute : words.unmute" :title="volume ? words.mute : words.unmute" @click="toggleMute">
              <Glyph :name="volume ? 'volume' : 'muted'" />
            </button>
            <input v-model.number="volume" type="range" min="0" max="1" step="0.01" :aria-label="words.volume" :title="Math.round(volume * 100) + '%'" />
          </div>
          <button :aria-pressed="clicks" @click="toggleClicks"><Glyph name="waveform" :size="15" />{{ words.clicks }}</button>
        </div>
      </section>

      <section class="panel timeline">
        <div class="overview" role="group" :aria-label="words.overview">
          <div class="sections">
            <button v-for="(s, i) in sheet.sections" :key="s.at" :style="blockStyle(s.at, sheet.sections[i + 1]?.at ?? duration, 0, duration)"
              :title="clock(s.at) + ' · ' + s.name" :aria-current="currentSection === s" @click="jump(s.at)">{{ s.name }}</button>
          </div>
          <SeekWave class="overview-plot" :peaks="peaks" :duration="duration" :start="0" :span="duration"
            :color="light ? '#5872aa' : '#7789b8'" :viewport-start="start" :viewport-span="span"
            :title="words.windowHint" @pan="panTo" @scrub="scrubbing = $event">
            <span v-if="waveError || (!peaks && !audioError)" class="wave-hint">{{ waveError ? words.waveError : words.waveLoading }}</span>
            <span class="played" :style="blockStyle(0, position, 0, duration)"></span>
            <span v-if="loopValid" class="overview-loop" :style="blockStyle(loop.a!, loop.b!, 0, duration)"></span>
            <span class="viewport" :style="blockStyle(start, finish, 0, duration)"></span>
            <span v-for="s in sheet.sections" :key="s.at" class="section-mark" :title="s.name" :style="{ left: pct(s.at, 0, duration) }"></span>
            <span class="overview-headline" :style="{ left: pct(position, 0, duration) }"></span>
          </SeekWave>
          <input class="sr-only overview-slider" type="range" min="0" :max="duration - span" step="0.001"
            :value="start" :aria-label="words.panWindow" :aria-valuetext="clock(start) + ' – ' + clock(finish)"
            @input="panTo(Number(val($event)))" @keydown.left.prevent="panTo(start - 1)" @keydown.right.prevent="panTo(start + 1)" />
        </div>

        <div class="timeline-tools">
          <div class="tool-title"><h2>{{ words.timeline }}</h2>
            <button class="icon-button" :aria-label="words.prevWindow" :title="words.prevWindow" :disabled="start <= 0" @click="browse(-1)"><Glyph name="prev" :size="15" /></button>
            <span>{{ clock(start, 1) }} – {{ clock(finish, 1) }}</span>
            <button class="icon-button" :aria-label="words.nextWindow" :title="words.nextWindow" :disabled="finish >= duration" @click="browse(1)"><Glyph name="next" :size="15" /></button>
          </div>
          <div class="tool-options">
            <div class="segmented" :aria-label="words.zoom">
              <button v-for="z in zoomValues" :key="z" :aria-pressed="zoom === z" @click="changeZoom(z)">{{ z }}s</button>
            </div>
            <button class="follow" :aria-pressed="follow" @click="follow = !follow; if (follow) reveal(position)"><Glyph name="target" :size="16" />{{ words.follow }}</button>
            <select :key="sheet.id" :aria-label="words.section" :value="currentSection?.at ?? ''" @change="jump(Number(val($event)))">
              <option value="">{{ words.section }}</option>
              <option v-for="section in sheet.sections" :key="section.at" :value="section.at">{{ clock(section.at, 0) }} · {{ section.name }}</option>
            </select>
          </div>
        </div>
        <div class="board">
          <div class="lane-labels" aria-hidden="true">
            <div class="wave-label"><Glyph name="waveform" :size="18" /></div>
            <div class="lyric-label"><Glyph name="lyrics" :size="16" />{{ words.lyrics }}</div>
            <div class="hand"><Glyph name="hand" :size="17" />{{ words.hand }}</div>
            <div class="voice"><Glyph name="voice" :size="17" />{{ words.voice }}</div>
          </div>
          <div ref="chart" class="chart" @pointermove="dragMove" @pointerup="dragStop($event)" @pointercancel="dragStop($event, true)" @lostpointercapture="dragStop($event, true)">
            <div v-if="loopValid && loop.b! > start && loop.a! < finish" class="loop-fill" :class="{ enabled: loop.enabled }" :style="blockStyle(loop.a!, loop.b!)"></div>
            <div v-for="t in ticks" :key="t" class="tick" :class="{ right: t > finish - span * 0.045 }" :style="{ left: pct(t) }"><span>{{ clock(t, zoom <= 4 ? 1 : 0) }}</span></div>
            <SeekWave class="ruler" :peaks="peaks" :duration="duration" :start="start" :span="span" :color="light ? '#49649a' : '#899dcb'" :title="words.seekHint"
              @seek="jump($event, true)" @scrub="scrubbing = $event" />
            <div class="lyric-lane" @pointerdown.self="seekLane">
              <button v-for="line in windowLines" :key="line.at" :style="blockStyle(line.at, line.end)"
                :class="{ active: sheet.lines[currentLine]?.at === line.at, anchor: selected?.cue.line === line.at }"
                :title="clock(line.at) + ' · ' + line.text" @click="jump(line.at)">{{ line.text }}</button>
            </div>
            <div v-for="lane in lanes" :key="lane.key" class="lane" :class="lane.key" :aria-label="lane.name" @pointerdown.self="seekLane">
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
          <div class="clipboard-controls">
            <button :disabled="!selected || saving" :title="words.copyHint + ' (' + modifier + 'C)'" @click="copySelection">
              <Glyph name="copy" :size="15" />{{ words.copy }}
            </button>
            <button :disabled="!copiedCue || saving" :title="words.pasteHint + ' (' + modifier + 'V)' + (copiedCue ? ' · ' + cueDescription(copiedCue) : '')" @click="pasteSelection">
              <Glyph name="paste" :size="15" />{{ words.paste }}
            </button>
          </div>
          <div class="add-controls">
            <button class="hand" :disabled="saving" @click="addCue('tap')"><Glyph name="plus" :size="15" />{{ words.addHand }}</button>
            <button class="voice" :disabled="saving" @click="addCue('reply')"><Glyph name="plus" :size="15" />{{ words.addVoice }}</button>
            <button class="voice sing" :disabled="saving || !currentSing" @click="addCue('sing')"
              :title="!currentSing ? words.singUnavailable : (existingSing ? words.selectSing : words.addSing) + ' · ' + currentSing.label + ' · ' + clock(currentSing.at) + ' – ' + clock(currentSing.end)">
              <Glyph :name="existingSing ? 'target' : 'plus'" :size="15" />{{ existingSing ? words.selectSing : words.addSing }}
            </button>
          </div>
        </div>
      </section>

      <p v-if="feedback" class="feedback" role="status">{{ feedback }}</p>
      <p v-if="audioError" class="notice warning" role="status">
        {{ audioError }} <button @click="load(base + '/' + sheet.id + '/audio')">{{ words.retry }}</button>
      </p>
      <p v-if="saveError || (notice && notice !== words.saved)" class="notice warning" role="status">{{ saveError || notice }}</p>
      <section v-if="activeIssues.length" class="panel issues" role="status">
        <strong>{{ words.fixIssues }}</strong>
        <button v-for="(issue, i) in activeIssues" :key="i" :disabled="!issue.id" @click="locate(issue.id)">{{ issue.id ? clock(rows.find(r => r.id === issue.id)?.cue.at ?? 0) + ' · ' : '' }}{{ issue.message }}</button>
      </section>

      <div class="lower">
        <SheetNavigator :key="sheet.id" :lines="sheet.lines" :sections="sheet.sections" :rows="ordered" :calls="catalog.calls" :position="position"
          :current-line="currentLine" :selected-id="selectedId" :anchor="selected?.cue.line" @jump="jump" @select="locate" />
        <section v-if="!selected" class="panel inspector nearby">
          <header class="panel-header"><h2>{{ words.nearby }}</h2><small>{{ words.dragHelp }}</small></header>
          <button v-for="{ id, cue } in nearby" :key="id" :class="{ live: cue.at <= position && cue.end > position }" @click="locate(id)">
            <time>{{ clock(cue.at) }}</time>
            <span class="lane-tag" :class="voices.has(cue.kind) ? 'voice' : 'hand'">
              <Glyph :name="voices.has(cue.kind) ? 'voice' : 'hand'" :size="15" />{{ kindName(cue.kind) }}
            </span>
            <strong>{{ cue.label && cue.label !== kindName(cue.kind) ? cue.label : lyricByTime.get(cue.line) }}</strong>
            <span class="duration">{{ sec(cue.end - cue.at) }} {{ words.seconds }}</span>
            <Glyph name="next" :size="16" />
          </button>
          <p v-if="!nearby.length" class="muted">{{ words.noCue }}</p>
        </section>
        <template v-else>
          <section class="panel inspector">
            <header class="panel-header">
              <h2>{{ words.editCue }}</h2>
              <span class="lane-tag" :class="voices.has(selected.cue.kind) ? 'voice' : 'hand'">{{ voices.has(selected.cue.kind) ? words.voice : words.hand }}</span>
              <div class="adjacent">
                <button class="icon-button" :disabled="!selectedIndex" :title="words.prevCue + ' (,)'" :aria-label="words.prevCue" @click="adjacent(-1)"><Glyph name="prev" :size="15" /></button>
                <span>{{ selectedIndex + 1 }} / {{ ordered.length }}</span>
                <button class="icon-button" :disabled="selectedIndex === ordered.length - 1" :title="words.nextCue + ' (.)'" :aria-label="words.nextCue" @click="adjacent(1)"><Glyph name="next" :size="15" /></button>
                <button class="icon-button" :title="words.deselect + ' (Esc)'" :aria-label="words.deselect" @click="choose('')"><Glyph name="close" :size="15" /></button>
              </div>
            </header>
            <div v-memo="[selected, saving, sheet]" class="cue-fields">
              <label><span>{{ words.kind }}</span><select :value="selected.cue.kind" :disabled="saving" @change="setKind(val($event))">
                <option v-for="[kind, name] in actionKinds" :key="kind" :value="kind" :disabled="kind === 'sing' && !singByLine.get(selected.cue.line)">{{ name[0] }}</option>
              </select></label>
              <label><span>{{ selected.cue.kind === 'sing' ? words.singLabel : words.label }}</span><input :key="selected.id" :value="selected.cue.label" :placeholder="words.labelPlaceholder" maxlength="500" :disabled="saving" @change="patch({ label: val($event) })" @keydown.enter="!$event.isComposing && ($event.target as HTMLInputElement).blur()" /></label>
              <div class="anchor">
                <label><span>{{ words.anchor }}</span><select :value="selected.cue.line" :disabled="saving" @change="setAnchor(Number(val($event)))">
                  <option v-for="l in sheet.lines" :key="l.at" :value="l.at" :disabled="selected.cue.kind === 'sing' && !singByLine.get(l.at)">{{ clock(l.at, 1) }} · {{ l.text }}</option>
                </select></label>
                <button v-if="selected.cue.kind === 'sing'" :disabled="saving || !singByLine.get(selected.cue.line)"
                  :title="words.fitSingHint" @click="applySing(selected.cue.line)">{{ words.fitSing }}</button>
              </div>
            </div>
            <div class="cue-actions">
              <button @click="jump(selected.cue.at)"><Glyph name="target" :size="15" />{{ words.jumpCue }}</button>
              <button @click="audition"><Glyph name="loop" :size="15" />{{ words.audition }}</button>
              <button class="danger" :disabled="saving" @click="removeCue"><Glyph name="remove" :size="16" />{{ words.remove }}</button>
            </div>
          </section>

          <section class="panel inspector points">
            <header class="panel-header">
              <h2>{{ interval ? words.interval : words.hits }}</h2>
              <span v-if="selected.cue.hits?.length" class="counter">{{ selected.cue.hits.length }}</span>
              <span class="duration">{{ words.length }} {{ sec(selected.cue.end - selected.cue.at) }} {{ words.seconds }}</span>
              <button v-if="!interval" class="add-hit" :disabled="saving || !canAddHit" :title="canAddHit ? words.addHit : words.hitUnavailable" @click="addHit"><Glyph name="plus" :size="14" />{{ words.addHit }}</button>
              <button v-if="typeof target === 'number' && (target !== 0 || voices.has(selected.cue.kind))" class="icon-button danger"
                :disabled="saving" :title="words.removeHit" :aria-label="words.removeHit" @click="removeHit"><Glyph name="remove" :size="15" /></button>
            </header>
            <div v-memo="[selected, target, saving]" class="timing">
              <button :aria-pressed="target === 'whole'" @click="target = 'whole'">{{ words.whole }}</button>
              <div v-for="part in (['at', 'end'] as const)" :key="part" class="boundary" :class="{ aimed: target === part }">
                <div><label :for="'time-' + part">{{ words[part] }}</label>
                  <button :disabled="saving" :aria-label="words[part] + words.usePlayhead" :title="words[part] + words.usePlayhead" @click="align(part)">
                    <Glyph name="target" :size="13" />{{ part === 'at' ? 'I' : 'O' }}
                  </button>
                </div>
                <input :id="'time-' + part" :key="selected.id" type="number" step="0.001" :value="sec(selected.cue[part])" :disabled="saving" @focus="target = part" @change="timeInput($event, part)" @keydown.enter="($event.target as HTMLInputElement).blur()" />
              </div>
            </div>
            <JumpFill v-if="selected.cue.kind === 'jump'" :cue="selected.cue" :peaks="peaks" :duration="duration"
              :loading="!peaks && !waveError && !audioError" :disabled="saving" @apply="applyJumpHits" />
            <p v-if="selected.cue.kind === 'ppph'" class="muted">{{ words.ppphHint }}</p>
            <div v-if="selected.cue.hits?.length" :key="selected.id" ref="hitList" v-memo="[selected, target, saving]" class="hit-list" :class="{ ppph: selected.cue.kind === 'ppph' }">
              <label v-for="(hit, i) in selected.cue.hits" :key="selected.id + ':' + i" :class="{ aimed: target === i }"><span>{{ pointLabel(selected.cue, i) }}</span>
                <input type="number" step="0.001" :value="sec(hit)" :disabled="saving" :aria-label="words.hits + ' ' + pointLabel(selected.cue, i)" @focus="target = i" @change="timeInput($event, i)" @keydown.enter="($event.target as HTMLInputElement).blur()" />
              </label>
            </div>
            <p v-else class="muted">{{ interval ? words.intervalHint : words.noHits }}</p>
            <div class="nudge">
              <select v-model.number="step" :aria-label="words.step" :title="words.step"><option v-for="ms in [1, 10, 25, 50, 100]" :key="ms" :value="ms">{{ ms }} ms</option></select>
              <button :disabled="saving" :aria-label="'−' + step + ' ms'" @click="nudge(-1)">−</button>
              <button :disabled="saving" :aria-label="'+' + step + ' ms'" @click="nudge(1)">+</button>
              <button :disabled="saving" @click="align(target)">{{ words.usePlayhead }}</button>
            </div>
          </section>
        </template>
      </div>
      <footer class="footer">
        <small>{{ words.shortcuts }}</small>
        <input v-model="note" :disabled="saving" :aria-label="words.notes" :placeholder="words.notes" :title="words.notesHint" maxlength="240" />
      </footer>
      <TrackRecords v-model="specialNote" :references="sheet.references" :review="sheet.review" :saving="saving"
        @update:model-value="changed" @commit-note="record()" @jump="jump" />
    </template>
  </main>
  <dialog ref="confirmSwitch" class="dialog" role="alertdialog" aria-labelledby="discard-title"
    @cancel="saving && $event.preventDefault()" @close="pendingTrack = ''" @keydown.stop>
    <h2 id="discard-title">{{ words.leaveTrack }}</h2>
    <p>{{ words.switchTo.replace('{title}', () => pendingTitle) }}</p>
    <p v-if="saveError" role="alert" class="danger">{{ saveError }}</p>
    <p v-else-if="issues.length">{{ words.fixIssues }}{{ issues[0].message }}</p>
    <div>
      <button :disabled="saving" autofocus @click="confirmSwitch?.close()">{{ words.keepEditing }}</button>
      <button class="danger" :disabled="saving" @click="finishSwitch(false)">{{ words.discard }}</button>
      <button class="primary" :disabled="saving || !!issues.length" @click="finishSwitch(true)">{{ saving ? words.saving : words.saveAndSwitch }}</button>
    </div>
  </dialog>
</template>
