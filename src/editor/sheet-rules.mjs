export const vocalKinds = ['sing', 'reply', 'alert']
export const regularKinds = ['tap', 'fast', 'hit', 'jump', 'raise']
const intervalKinds = new Set(['tap', 'fast', 'hit', 'raise'])
export const isIntervalKind = kind => intervalKinds.has(kind)
export function cuePoints(cue) {
  if (isIntervalKind(cue.kind)) return []
  return cue.hits?.length ? cue.hits : [cue.at]
}
export const usesHands = kind => kind !== 'sing' && kind !== 'reply'
// 整段移动时用毫秒计算相对位置，保留原来的歌词锚点。
export function moveCue(cue, time) {
  const ms = Math.round(time * 1000)
  const delta = ms - Math.round(cue.at * 1000)
  const shift = t => (Math.round(t * 1000) + delta) / 1000
  const moved = { ...cue, at: ms / 1000, end: shift(cue.end) }
  if (cue.hits) moved.hits = cue.hits.map(shift)
  return moved
}
export function pasteCue(cue, time, lines, duration) {
  const copy = moveCue(cue, time)
  if (copy.at < 0 || copy.end > duration || !lines.length) return
  copy.line = (lines.findLast(line => line.at <= copy.at) ?? lines[0]).at
  return copy
}
export function singCueForLine(lines, index, duration) {
  const line = lines[index]
  if (!line?.text.trim() || line.text.trim() === '♪') return
  const end = lines[index + 1]?.at ?? duration
  return { kind: 'sing', label: line.text, line: line.at, at: line.at, end }
}
export const alertLabel = 'Hai Se-no Hai-Hai-HaiHaiHaiHai'
// A round is complete only when the upward Hai lands.
export const ppphWord = index => index % 2 === 0 ? 'wu' : 'hai'
export const ppphRounds = points => Math.floor(points / 2)
export const ppphLabel = points => points && points % 2 === 0 ? 'PPPH ×' + ppphRounds(points) : 'PPPH'
const timestamp = n => Number.isFinite(n) && n === Math.round(n * 1000) / 1000

export function sheetIssues({ sections, cues }, lines, duration, calls, { historical = false, allowLegacyHits = false } = {}) {
  const anchors = new Map(lines.map(l => [l.at, l.text]))
  const issues = []
  if (!sections.length || !sections.every((s, i, a) => s.name?.trim() && anchors.has(s.at) && (!i || a[i - 1].at < s.at))) issues.push({ message: '段落的歌词锚点或顺序无效' })
  if (!cues.length) issues.push({ message: '至少保留一个 Call' })
  const ends = { hand: 0, voice: 0 }
  const handLines = new Map()
  let lastHandLine = -Infinity
  for (const [index, c] of cues.entries()) {
    const fail = message => issues.push({ index, message })
    const label = typeof c.label === 'string' ? c.label : ''
    if (!anchors.has(c.line)) fail('没有对应的歌词行')
    if (!timestamp(c.at) || !timestamp(c.end) || c.at < 0 || c.at >= c.end || c.end > duration) fail('起止时间超出歌曲范围，或结束不晚于开始')
    if (!Object.hasOwn(calls, c.kind) || !label.trim()) fail('请选择动作，并填写标记或喊词')
    const voice = vocalKinds.includes(c.kind)
    // 警报在声轨编辑，同时占用双手。冻结初稿沿用原双轨规则。
    const hand = historical ? !voice : usesHands(c.kind)
    if ((voice && ends.voice > c.at) || (hand && ends.hand > c.at))
      fail('和前一个同轨 Call 重叠（警报同时占用手部和声部）')
    if (Number.isFinite(c.end)) {
      if (voice) ends.voice = Math.max(ends.voice, c.end)
      if (hand) ends.hand = Math.max(ends.hand, c.end)
    }
    if (hand && !historical) {
      if (c.line < lastHandLine) fail('手势的歌词锚点早于上一个手势，请按换手顺序分行定位')
      lastHandLine = c.line
      const previous = handLines.get(c.line)
      if (previous && previous !== c.kind && (regularKinds.includes(previous) || regularKinds.includes(c.kind)))
        fail(`同一句不能同时标「${calls[previous]?.[0] ?? previous}」和「${calls[c.kind]?.[0] ?? c.kind}」，请统一挥法或分开歌词锚点`)
      handLines.set(c.line, c.kind)
    }
    const hits = c.hits ?? []
    if (!Array.isArray(hits) || !hits.every((t, i) => timestamp(t) && t >= c.at && t < c.end && (!i || hits[i - 1] < t))) {
      fail('落点必须按顺序排列，并且位于起点和收尾之间')
      continue
    }
    if (!voice) {
      const count = label.match(/ ×(\d+)$/)
      if (isIntervalKind(c.kind) && !(allowLegacyHits && hits.length)) {
        if (c.hits != null || count) fail('该动作只标起点和收尾，不写落点或次数')
        continue
      }
      if (!hits.length || hits[0] !== c.at) fail('手部动作的第一个落点必须等于起点')
      if (c.kind === 'ppph') {
        if (!hits.length || hits.length % 2) fail('PPPH 每轮两个落点，先收棒拖长 Wu，再上击喊 Hai')
        else if (label !== ppphLabel(hits.length)) fail('按落点数，标记应为「' + ppphLabel(hits.length) + '」')
      } else if (count && +count[1] !== hits.length) fail('标记上的次数与落点数量不符')
    }
    if (c.kind === 'alert' && (label !== alertLabel || hits.length !== 8 || hits[0] !== c.at))
      fail('警报须从起点开始标八个落点，喊词为 ' + alertLabel)
    if (c.kind === 'reply' && c.hits && label.split(' ').length !== hits.length) fail('回应的每组喊词对应一个落点，请用空格分开')
    if (c.kind === 'sing') {
      const part = label.replace(/[!！]$/, '').replace(/ ×\d+$/, '')
      if (!part || !anchors.get(c.line)?.includes(part)) fail('跟唱词必须来自选中的歌词行')
    }
  }
  return issues
}
