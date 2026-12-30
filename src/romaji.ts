import type { RomajiSpan } from './types'

export interface RomajiPart {
  text: string
  reading?: string
}

export interface CueWord {
  text: string
  parts: RomajiPart[]
}

export function romajiParts(text: string, romaji?: RomajiSpan[], from = 0, to = text.length): RomajiPart[] {
  if (!romaji?.length) return [{ text: text.slice(from, to) }]
  const parts: RomajiPart[] = []
  let offset = from
  for (const [start, end, reading] of romaji) {
    if (end <= from) continue
    if (start >= to) break
    const s = Math.max(start, from)
    const e = Math.min(end, to)
    if (offset < s) parts.push({ text: text.slice(offset, s) })
    parts.push({ text: text.slice(s, e), reading })
    offset = e
  }
  if (offset < to) parts.push({ text: text.slice(offset, to) })
  return parts.length ? parts : [{ text: text.slice(from, to) }]
}

export function splitCueWords(label: string, splitBySpace: boolean, romaji?: RomajiSpan[]): CueWord[] {
  if (!splitBySpace) return [{ text: label, parts: romajiParts(label, romaji) }]
  const words: CueWord[] = []
  let i = 0
  while (i < label.length) {
    while (i < label.length && label[i] === ' ') i++
    if (i >= label.length) break
    const start = i
    while (i < label.length && label[i] !== ' ') i++
    words.push({ text: label.slice(start, i), parts: romajiParts(label, romaji, start, i) })
  }
  return words.length ? words : [{ text: label, parts: romajiParts(label, romaji) }]
}
