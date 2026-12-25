export interface EditorTrack {
  id: string
  title: string
  artist: string
  aliases: string[]
  teams: string[]
  units: string[]
}
export function normalizeSearch(text: string): string
export function searchTracks(tracks: EditorTrack[], query: string): EditorTrack[]
