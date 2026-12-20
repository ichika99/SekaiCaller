import type { Line, Sheet } from '../types'
export const vocalKinds: string[]
export const regularKinds: string[]
export function usesHands(kind: string): boolean
export const alertLabel: string
export function sheetIssues(sheet: Sheet, lines: Line[], duration: number, calls: Record<string, [string, string]>, options?: { historical?: boolean }): { index?: number; message: string }[]
