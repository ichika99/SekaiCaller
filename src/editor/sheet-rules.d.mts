import type { Cue, Line, Sheet } from '../types'
export const vocalKinds: string[]
export const regularKinds: string[]
export function isIntervalKind(kind: string): boolean
export function cuePoints(cue: Cue): number[]
export function usesHands(kind: string): boolean
export function moveCue(cue: Cue, time: number): Cue
export function pasteCue(cue: Cue, time: number, lines: Line[], duration: number): Cue | undefined
export function singCueForLine(lines: Line[], index: number, duration: number): Cue | undefined
export const alertLabel: string
export function ppphWord(index: number): 'wu' | 'hai'
export function ppphRounds(points: number): number
export function ppphLabel(points: number): string
export function sheetIssues(sheet: Sheet, lines: Line[], duration: number, calls: Record<string, [string, string]>, options?: { historical?: boolean; allowLegacyHits?: boolean }): { index?: number; message: string }[]
