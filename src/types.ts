export interface Entry {
  songId?: string
  title?: string
  no: number
  encore: boolean
}
export interface Show {
  id: string
  series: string
  edition: number | string
  unit?: string
  city: string
  slot: string
  times?: string[]
  poster: string
  date: string
  name: string
  source: string
  entries: Entry[]
}
interface Appearance {
  show: Show
  e: Entry
}
export interface Song {
  id: string
  gameId: number
  artist: string
  title: string
  units: string[]
  aliases: string[]
  cover: string
  callGroups: string[]
  appearances: Appearance[]
  editions: Appearance[]
  keys: string[]
}
export type ViewMode = 'list' | 'grid'
export interface Section {
  at: number
  name: string
}
export type RomajiSpan = [start: number, end: number, reading: string]
export interface Line {
  at: number
  text: string
  romaji?: RomajiSpan[]
}
export interface Cue {
  at: number
  end: number
  line: number
  kind: string
  label: string
  romaji?: RomajiSpan[]
  hits?: number[]
}
export interface Sheet {
  sections: Section[]
  cues: Cue[]
}
export interface Track {
  duration: number
  source: string
  specialNoteHtml?: string
  lines: Line[]
  draft: Sheet
  reviewed?: Sheet
}
export type Voice = {
  delay?: number
  gain: number
  dur: number
} & (
  | { type: 'noise'; freq: number; q: number }
  | { type: 'tone'; f1: number; f2: number; wave: OscillatorType; attack?: number }
)
export interface Hit {
  lane: string
  color: string
  width: number
  height: number
  radius: string
  rotate: number
  mobileScale: number
}
export interface Catalog {
  songs: Omit<Song, 'appearances' | 'editions' | 'keys'>[]
  shows: Show[]
  available: string[]
  site: {
    name: string
    defaultTrack: string
    legacySongIds?: Record<string, string>
    defaultLocale: string
    guideLinks: Record<'youtube' | 'bilibili' | 'venueRules' | 'seating' | 'cheering', string>
    locales: string[]
    home: { units: string[]; featured: string[]; shows: string[] }
    pageSize: Record<ViewMode, number>
    callGroups: Record<string, string[]>
    series: Record<string, string>
    teams: Record<string, [string, string]>
  }
  dictionaries: Record<
    string,
    Record<string, string> & {
      calls: Record<string, [string, string]>
      sections: Record<string, string>
      portrait: Record<string, string>
    }
  >
  hitTimeline: {
    windowSec: { mobile: number; desktop: number; mobileBreakpoint: number }
    pastRatio: number
    hitToleranceSec: number
    pastFadeSec: number
    lanes: Record<string, { top: string }>
    defaultHit: Hit
    kinds: Record<string, Partial<Hit>>
  }
  cueSfx: {
    defaults: { cues: Record<string, { visible: boolean; sound: boolean | null }>; mode: string; volume: number; offsetMs: number }
    offsetRangeMs: [number, number]
    offsetStepMs: number
    lookaheadSec: number
    vocalKinds: string[]
    compressor: DynamicsCompressorOptions
    voices: Record<string, Voice[]>
  }
}
