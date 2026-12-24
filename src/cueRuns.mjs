import { regularKinds, usesHands } from './editor/sheet-rules.mjs'

// Join adjacent movements for the lyric display only. A short release between
// strokes is common, so also check whether the next stroke is on cadence.
function continues(previous, cue) {
  if (!previous || previous.kind !== cue.kind) return false
  if (regularKinds.includes(cue.kind) && previous.line === cue.line) return true
  // Keep each explicitly counted PPPH group aligned with its live counter.
  if (cue.kind === 'alert' || cue.kind === 'ppph') return false
  if (['choreo', 'special'].includes(cue.kind) && previous.label !== cue.label) return false
  if (cue.at - previous.end <= 0.12) return true
  const hits = previous.hits
  if (!hits || !cue.hits || hits.length < 2 || cue.hits.length < 2) return false
  const step = cue.at - hits.at(-1)
  return Math.abs(step - (hits.at(-1) - hits.at(-2))) <= 0.08 &&
    Math.abs(step - (cue.hits[1] - cue.at)) <= 0.08
}

export function cueRuns(cues) {
  const runs = []
  let hand
  for (const cue of cues) {
    if (!usesHands(cue.kind)) {
      runs.push(cue)
    } else if (continues(hand, cue)) {
      hand.end = cue.end
      if (cue.hits) (hand.hits ??= []).push(...cue.hits)
      hand.label = hand.label.replace(/ ×\d+$/, '')
    } else {
      hand = { ...cue }
      if (cue.hits) hand.hits = [...cue.hits]
      runs.push(hand)
    }
  }
  return runs
}

// A new hand marker takes over the row even if the last stroke of the
// preceding phrase lands just after the lyric changes.
export function cueRanges(runs, lines, sections) {
  const starts = new Map(lines.map((l, i) => [l.at, i]))
  let nextHand = lines.length
  const ranges = []
  for (let i = runs.length - 1; i >= 0; i--) {
    const c = runs[i]
    const first = starts.get(c.line)
    let last = first
    let until = c.end
    if (usesHands(c.kind)) {
      while (last + 1 < nextHand) {
        const at = lines[last + 1].at
        if (at >= c.end || (c.end - at < 0.32 && (c.hits?.at(-1) ?? c.at) < at)) break
        last++
      }
      nextHand = first
    } else {
      until = Math.min(c.end, lines[first + 1]?.at ?? Infinity)
    }
    ranges[i] = { first, last, until, showLabel: true }
  }

  // Cadence determines the active intervals, not whether to repeat a name.
  // A carry-over already names the movement at the start of the new section.
  let previousKind
  let previousLast = -Infinity
  for (const [i, cue] of runs.entries()) {
    if (!usesHands(cue.kind)) continue
    if (regularKinds.includes(cue.kind) && cue.kind === previousKind) {
      ranges[i].showLabel = sections.some(s => previousLast < s.at && s.at <= cue.line)
    }
    previousKind = cue.kind
    previousLast = lines[ranges[i].last].at
  }
  return ranges
}
