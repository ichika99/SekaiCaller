import type { Cue, Line, Section } from './types'
export function cueRuns(cues: Cue[]): Cue[]
export function cueRanges(runs: Cue[], lines: Line[], sections: Section[]): {
  first: number; last: number; until: number; showLabel: boolean
}[]
