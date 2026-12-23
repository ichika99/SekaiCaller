import type { Catalog, Show, Song } from './types'

export async function getData<T>(id: string): Promise<T> {
  const response = await fetch('data/' + id + '.json')
  if (!response.ok) throw Error('HTTP ' + response.status)
  return response.json()
}
const catalog = await getData<Catalog>('catalog')
export const { shows, site, dictionaries, available, hitTimeline, cueSfx } = catalog
export const loadPref = (k: string, d: string) => {
  try {
    return localStorage.getItem('pjsk.' + k) ?? d
  } catch {
    return d
  }
}
export function pref(k: string, v: string | number) {
  try {
    localStorage.setItem('pjsk.' + k, String(v))
  } catch {}
}
const preferred = loadPref('locale', site.defaultLocale)
export const locale = site.locales.includes(preferred) ? preferred : site.defaultLocale
export const L: Catalog['dictionaries'][string] = {
  ...dictionaries[site.defaultLocale],
  ...dictionaries[locale],
}
export const format = (k: string, n: string | number) => L[k].replace('{n}', () => String(n))
export const calls = L.calls
export const teams: Record<string, string> = {},
  short: Record<string, string> = {}
for (const [k, [a, b]] of Object.entries(site.teams)) {
  teams[k] = k === 'other' ? L.other : a
  short[k] = k === 'other' ? L.other : b
}
document.documentElement.lang = locale
export const time = (t: number) =>
  [Math.floor(t / 60), Math.floor(t % 60)].map((n) => String(n).padStart(2, '0')).join(':')
export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
const normalize = (s: string) =>
  String(s)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 96))
    .replace(/[\s\p{P}\p{S}]/gu, '')
const key = (s: string) => normalize(s) || s.trim().normalize('NFKC').toLowerCase()
export const readyFor = (s: Song) => available.includes(s.id)
export const songPath = (s: Song, origin = '') => '#song/' + s.id + origin
export const ordinal = (n: number) =>
  n + ([11, 12, 13].includes(n % 100) ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th')
export const seriesName = (k: string) => L[k] || site.series[k]
export const seriesId = (s: Show) => [s.series, s.edition, s.unit].filter(Boolean).join('-')
export const editionLabel = (s: Show) => (typeof s.edition === 'number' ? ordinal(s.edition) : s.edition)
export function cardTitle(s: Show) {
  if (s.series === 'colorful') return editionLabel(s) + ' · ' + s.name
  if (s.series === 'thanks') return format('anniversary', editionLabel(s))
  return s.name
}
export const fmtEdition = (s: Show) =>
  [L[s.series + 'Short'] || seriesName(s.series), editionLabel(s), s.unit && short[s.unit]]
    .filter(Boolean)
    .join(' ')
export const fmtShow = (s: Show) =>
  [seriesName(s.series), editionLabel(s)].join(' ') + (s.name === site.series[s.series] ? '' : ' · ' + s.name)
export const showInfo = (s: Show) =>
  [L[s.city] || s.city, s.date, L[s.slot] || s.slot, s.times?.join(' / ')].filter(Boolean).join(' · ')
export const songs: Song[] = catalog.songs.map((s) => {
  const appearances = shows.flatMap((show) =>
    show.entries.filter((e) => e.songId === s.id).map((e) => ({ show, e })),
  )
  const editions = [...new Map(appearances.map((a) => [seriesId(a.show), a])).values()]
  const keys = [s.title, ...s.aliases, s.artist, ...s.units.flatMap((u) => [teams[u], short[u]])].map(key)
  return { ...s, appearances, editions, keys }
})
export const songsById = new Map(songs.map((s) => [s.id, s]))
export function searchable(s: Pick<Song, 'keys'> | string, q: string) {
  const keys = typeof s === 'string' ? [key(s)] : s.keys
  const ks = q.trim().split(/\s+/).filter(Boolean).map(key)
  if (!ks.length) return 0
  if (keys.includes(key(q))) return 0
  return ks.every((k) => keys.some((t) => t.includes(k)))
    ? keys.some((t) => t.startsWith(ks[0]))
      ? 1
      : 2
    : 99
}
