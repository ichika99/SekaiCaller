export function normalizeSearch(text) {
  const folded = text.trim().normalize('NFKC').toLowerCase()
    .replace(/[\u30a1-\u30f6]/g, c => String.fromCharCode(c.charCodeAt(0) - 96))
  return folded.replace(/[\s\p{P}\p{S}]/gu, '') || folded
}

export function searchTracks(tracks, query) {
  const phrase = normalizeSearch(query)
  if (!phrase) return tracks
  const terms = query.trim().split(/\s+/).filter(t => /[^\p{P}\p{S}]/u.test(t)).map(normalizeSearch)
  if (!terms.length) terms.push(phrase)
  // 仅在输入编号前缀时匹配完整 ID，避免搜索单个字母时命中全部曲目。
  const includeId = terms.some(t => t.startsWith('pjsk'))
  const matches = []
  for (const track of tracks) {
    const number = track.id.slice('pjsk-'.length)
    const keys = [track.title, ...track.aliases, track.artist, ...track.teams, ...track.units].map(normalizeSearch)
    keys.push(number)
    if (includeId) keys.push('pjsk' + number)
    let rank
    if (phrase === number || phrase === 'pjsk' + number) rank = 0
    else if (keys.includes(phrase)) rank = 1
    else if (terms.every(t => keys.some(k => k.includes(t)))) {
      rank = keys.some(k => k.startsWith(terms[0])) ? 2 : 3
    } else continue
    matches.push({ track, rank })
  }
  return matches.sort((a, b) => a.rank - b.rank).map(m => m.track)
}
