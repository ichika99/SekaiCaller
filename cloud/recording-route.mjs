// Both the private publisher and the public player use the same R2 key.
export function recordingRoute(pathname) {
  const audio = /^\/audio\/([a-f0-9]{64})\/([^/]+)$/.exec(pathname)
  if (!audio) return
  let file
  try {
    file = decodeURIComponent(audio[2])
  } catch {
    return
  }
  const title = /^pjsk-[1-9]\d*_([^<>:"/\\|?*#%\x00-\x1f\x7f]+)\.m4a$/.exec(file)?.[1]
  if (!title || title !== title.trim().normalize('NFC') || title.endsWith('.')) return
  const key = 'audio/' + audio[1] + '/' + file
  if (new TextEncoder().encode(key).length > 1024) return
  return { sha256: audio[1], key }
}
