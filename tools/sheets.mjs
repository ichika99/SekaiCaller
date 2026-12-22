import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { isIntervalKind, sheetIssues } from '../src/editor/sheet-rules.mjs'
import { renderSpecialNote } from '../src/editor/special-note.mjs'

export const revisionOf = (...parts) => createHash('sha256').update(JSON.stringify(parts)).digest('hex')
const cueFields = ['line', 'kind', 'label', 'at', 'end', 'hits']
const additionsId = /^[a-f0-9-]{36}$/
export const publicCue = ({ line, kind, label, at, end, hits }) => ({
  line, kind, label, at, end, ...(hits == null ? {} : { hits }),
})

// 旧谱换型可能继承原落点，例如里打改为里跳。先合并修订，再为练习和调谱去掉区间动作的落点。
export function practiceCue(cue) {
  const result = publicCue(cue)
  if (isIntervalKind(result.kind)) {
    delete result.hits
    result.label = result.label.replace(/ ×\d+$/, '')
  }
  return result
}

export function readTrackSheet({ id, duration, sha256 }, stem, root = new URL('../', import.meta.url)) {
  const dir = new URL('source/tracks/' + encodeURIComponent(stem) + '/', root)
  const reviewPath = new URL('review.json', dir)
  const raw = readFileSync(new URL('blind.json', dir), 'utf8')
  const reviewed = readFileSync(reviewPath, 'utf8')
  const lyrics = readFileSync(new URL('lyrics.lrc', dir), 'utf8')
  const referenceText = readFileSync(new URL('references.json', dir), 'utf8')
  const record = JSON.parse(referenceText)
  assert.equal(record.songId, id)
  assert(record.lyrics?.trim() && record.recording?.trim() && /^\d{4}-\d{2}-\d{2}$/.test(record.date))
  const refs = new Set()
  assert(Array.isArray(record.draft) && Array.isArray(record.check), id + ' 缺少初制或复核来源列表')
  for (const item of [...record.draft, ...record.check]) {
    assert(item.id?.trim() && !refs.has(item.id) && item.url?.trim() && item.note?.trim(), id + ' 来源缺项或 ID 重复')
    refs.add(item.id)
  }
  const draft = JSON.parse(raw)
  const review = JSON.parse(reviewed)
  assert(review.specialNote === undefined || typeof review.specialNote === 'string', id + ' 特别说明须为 Markdown 文本')
  assert.equal(createHash('sha256').update(raw.replace(/\r\n/g, '\n')).digest('hex'), review.draftSha256, id + ' 初稿有变更，请重新校对')
  const lines = lyrics.split(/\r?\n/).flatMap(line => {
    const m = /^\[(\d+):(\d+\.\d+)\]\s*(.*)$/.exec(line.trim())
    assert(!line.trim() || m && +m[2] < 60, id + ' 无效的歌词时间标签')
    assert(!m || !/^L\d+\s/.test(m[3]), id + ' 找句提示不能用作歌词')
    return m && m[3] ? [{ at: Math.round((+m[1] * 60 + +m[2]) * 1000) / 1000, text: m[3].trim() }] : []
  })
  assert(lines.length && lines.every((l, i) => l.at < duration && (!i || lines[i - 1].at < l.at)), id + ' 歌词时间顺序错误')
  return { draft, review, lines, refs, references: record, reviewPath, revision: revisionOf(raw, reviewed, lyrics, referenceText, duration, sha256) }
}

export function resolveReview(draft, review, refs) {
  const edits = new Map()
  const evidence = (basis, ids) => assert(typeof basis === 'string' && basis.trim() && Array.isArray(ids) && ids.every(k => refs.has(k)), '无效的修订依据')
  for (const change of review.changes) {
    const { at, kind, basis, refs: ids, remove, set, ...fields } = change
    const matches = draft.cues.flatMap((c, i) => c.at === at && c.kind === kind ? [i] : [])
    assert.equal(matches.length, 1, '修订未匹配唯一事件')
    const index = matches[0]
    assert(!edits.has(index), '重复修订 ' + at)
    evidence(basis, ids)
    assert(!remove || remove === true && !set && !Object.keys(fields).length, '删除不能与改写并用 ' + at)
    assert(!set || !Object.keys(fields).length, '修订字段请统一写在 set 内 ' + at)
    edits.set(index, change)
  }
  const rows = draft.cues.flatMap((cue, i) => {
    const change = edits.get(i)
    if (!change) return [{ id: 'draft:' + i, cue: publicCue(cue) }]
    const { at, kind, basis, refs, remove, set, ...fields } = change
    return remove ? [] : [{ id: 'draft:' + i, cue: publicCue({ ...cue, ...(set ?? fields) }) }]
  })
  const added = new Set()
  for (const { id, cue, basis, refs: ids } of review.additions ?? []) {
    assert(typeof id === 'string' && additionsId.test(id) && !added.has(id), '新增事件 ID 无效或重复')
    assert(cue && typeof cue === 'object' && Object.keys(cue).every(k => cueFields.includes(k)), '新增事件字段无效')
    evidence(basis, ids)
    added.add(id)
    rows.push({ id: 'added:' + id, cue: publicCue(cue) })
  }
  return { edits, rows: rows.sort((a, b) => a.cue.at - b.cue.at) }
}

export function compileTrack(track, stem, calls, root) {
  const { id, duration } = track
  const { draft, review, lines, refs } = readTrackSheet(track, stem, root)
  const { rows } = resolveReview(draft, review, refs)
  const sheet = ({ sections, cues }, historical = false) => {
    const first = sheetIssues({ sections, cues }, lines, duration, calls, { historical, allowLegacyHits: true })[0]
    assert(!first, first && id + ' ' + (cues[first.index]?.at ?? '') + '：' + first.message)
    return { sections: sections.map(({ at, name }) => ({ at, name })), cues: cues.map(practiceCue) }
  }
  const hasReview = review.sections != null || review.changes.length > 0 || (review.additions?.length ?? 0) > 0
  const specialNoteHtml = renderSpecialNote(review.specialNote ?? '')
  return {
    duration, lines, draft: sheet(draft, hasReview),
    reviewed: hasReview ? sheet({ sections: review.sections ?? draft.sections, cues: rows.map(r => r.cue) }) : undefined,
    ...(specialNoteHtml ? { specialNoteHtml } : {}),
  }
}
