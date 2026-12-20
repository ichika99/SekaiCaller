export type Chant = 'hai' | 'wu'
const words: Chant[] = ['hai', 'wu']
const buffers = new Map<Chant, AudioBuffer>()
let loading: Promise<void> | undefined

// Decode once when the Call book opens, without starting a live audio context.
export function loadChants() {
  if (loading) return loading
  if (typeof OfflineAudioContext === 'undefined') return
  const decoder = new OfflineAudioContext(1, 1, 24000)
  loading = Promise.all(words.map(async word => {
    if (buffers.has(word)) return
    const response = await fetch('assets/sfx/' + word + '.wav')
    if (!response.ok) throw Error(word)
    buffers.set(word, await decoder.decodeAudioData(await response.arrayBuffer()))
  })).then(() => {}).catch(() => {
    // A missing sample should not prevent the song or other cues from playing.
    loading = undefined
  })
  return loading
}

export function chantBuffer(word: Chant) {
  return buffers.get(word)
}
