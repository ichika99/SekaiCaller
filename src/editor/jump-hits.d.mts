import type { Cue } from '../types'
export function jumpInterval(cue: Cue, peaks: Float32Array | undefined, duration: number): number | undefined
export function fillJumpHits(cue: Cue, interval: number): number[] | undefined
