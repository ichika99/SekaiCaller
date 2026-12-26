import { ref, shallowRef, type Ref } from 'vue'
import words from '../../source/locales/editor/zh-CN.json'
import type { Cue } from '../types'
import { clock } from './useAudio'

export type Row = { id: string; cue: Cue }
export type Edit = { title: string; detail: string; id?: string }
type State = Edit & { rows: Row[]; specialNote: string }
const labels = words.history
const interval = (cue: Cue) => clock(cue.at) + ' – ' + clock(cue.end)

function describe(before: Cue | undefined, after: Cue | undefined, name: (kind: string) => string, action?: string): Edit {
  const cue = (after ?? before)!
  const title = (verb: string) => verb + ' · ' + (cue.label || name(cue.kind))
  if (!before || !after) return { title: title(action ?? (after ? words.addition : words.remove)), detail: interval(cue) }
  const change = (verb: string, from: string, to: string) =>
    ({ title: title(verb), detail: from + ' → ' + to })
  if (before.kind !== after.kind) return change(labels.kind, name(before.kind), name(after.kind))
  if (before.line !== after.line) return change(labels.anchor, clock(before.line), clock(after.line))
  if (before.at !== after.at && before.end !== after.end) return change(labels.move, clock(before.at), clock(after.at))
  if (before.at !== after.at) return change(words.at, clock(before.at), clock(after.at))
  if (before.end !== after.end) return change(words.end, clock(before.end), clock(after.end))
  const a = before.hits ?? [], b = after.hits ?? []
  if (a.length !== b.length) return change(action ?? (b.length > a.length ? words.addHit : words.removeHit), String(a.length), String(b.length))
  const i = a.findIndex((t, index) => t !== b[index])
  if (i >= 0) return change(labels.hit + ' ' + (i + 1), clock(a[i]), clock(b[i]))
  return change(labels.label, before.label || '—', after.label || '—')
}

export function useEditHistory(rows: Ref<Row[]>, specialNote: Ref<string>, name: (kind: string) => string) {
  // 每次编辑只替换改动的行，未改动的行在各步之间共享。拖动中间帧不入栈。
  const states = shallowRef<State[]>([])
  const cursor = ref(0), saved = ref(0)
  function reset() {
    cursor.value = saved.value = 0
    states.value = [{ rows: rows.value, specialNote: specialNote.value, title: labels.start, detail: '' }]
  }
  function record(id?: string, action?: string) {
    const last = states.value[cursor.value]
    let edit: Edit
    if (id) {
      const before = last.rows.find(row => row.id === id)?.cue
      const after = rows.value.find(row => row.id === id)?.cue
      if (JSON.stringify(before) === JSON.stringify(after)) return false
      edit = describe(before, after, name, action)
    } else {
      if (last.specialNote === specialNote.value) return false
      edit = { title: words.change + ' · ' + words.specialNote, detail: '' }
    }
    if (saved.value > cursor.value) saved.value = -1
    states.value = [...states.value.slice(0, cursor.value + 1), {
      ...edit, id, rows: rows.value, specialNote: specialNote.value,
    }]
    cursor.value++
    return true
  }
  function restore(index: number) {
    const state = states.value[index]
    const edit = index === cursor.value - 1 ? states.value[cursor.value] : state
    rows.value = state.rows
    specialNote.value = state.specialNote
    cursor.value = index
    return edit.id
  }
  return { states, cursor, saved, reset, record, restore }
}
