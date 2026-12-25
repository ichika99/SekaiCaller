// 复用波形里每 5 ms 的双声道均方值。只取能量上升沿，减弱长音的影响。
function detectInterval(peaks, duration, at, end) {
  if (!peaks?.length || !(duration > 0)) return
  const hz = peaks.length / 3 / duration
  const start = Math.ceil(at * hz)
  // 限制拖动区间边界时的计算量。长段落以起手处的速度为准。
  const size = Math.floor(Math.min(end, at + 20, duration) * hz) - start
  if (size < 2 * hz) return
  const flux = new Float32Array(size)
  let a = 0, b = 0, c = 0, sum = 0
  for (let i = 0; i < size; i++) {
    const rms = Math.sqrt(peaks[(start + i) * 3 + 2])
    if (i >= 3) {
      flux[i] = Math.max(0, rms + a - b - c)
      sum += flux[i]
    }
    c = b
    b = a
    a = rms
  }
  if (!sum) return
  for (let i = 0; i < size; i++) flux[i] -= sum / size

  // 自相关同时检查一击、半击和多个周期，避免只跟到密集的鼓花。
  const correlation = new Float32Array(Math.ceil(4 * hz) + 2)
  for (let lag = 1; lag < correlation.length && lag <= size / 2; lag++) {
    let product = 0, left = 0, right = 0
    for (let i = lag; i < size; i++) {
      const x = flux[i], y = flux[i - lag]
      product += x * y
      left += x * x
      right += y * y
    }
    if (left && right) correlation[lag] = product / Math.sqrt(left * right)
  }
  function score(t) {
    const lag = t * hz, i = Math.floor(lag)
    return correlation[i] + (lag - i) * (correlation[i + 1] - correlation[i])
  }
  // 优先常见的两拍一声。短样本更容易碰巧对齐，证据不足时等手工第二点。
  let best = Math.max(0.25, 10 / Math.sqrt(size)), interval
  for (let ms = 460; ms <= 1000; ms++) {
    const t = ms / 1000
    const strength = score(t) + 0.85 * score(2 * t) + 0.55 * score(t / 2) + 0.4 * score(3 * t) + 0.5 * score(4 * t)
    const weighted = strength * (1 - 0.22 * ((ms - 700) / 300) ** 2)
    if (weighted > best) {
      best = weighted
      interval = t
    }
  }
  if (!interval) return
  // 里跳通常在第二拍进入，末声到收势约留一拍。隔次重音更稳定且
  // 慢一倍能留出这半个间隔时，优先推荐疏的一组，仍允许手选密度。
  const pulse = score(interval), slower = score(2 * interval)
  const remainder = ((end - at) / interval) % 2
  if (interval <= 0.8 && slower > Math.max(pulse, 0.05) &&
      (pulse < 0.05 || Math.abs(remainder - 1) < 0.125)) return 2 * interval
  if (pulse >= 0.05) return interval
}

export function jumpInterval(cue, peaks, duration) {
  const { hits, at, end } = cue
  if (cue.kind !== 'jump' || hits?.[0] !== at) return
  if (hits.length === 1) return detectInterval(peaks, duration, at, end)

  // 手工点优先。允许漏点造成的整倍间隔，不外推变速或切分段。
  const gaps = hits.slice(1).map((hit, i) => hit - hits[i]).sort((a, b) => a - b)
  const typical = gaps[Math.floor((gaps.length - 1) / 2)]
  if (typical < 0.25) return
  let steps = 0
  for (const gap of gaps) {
    const count = Math.round(gap / typical)
    if (!count || Math.abs(gap - count * typical) > Math.min(0.08, typical / 6)) return
    steps += count
  }
  return (hits.at(-1) - at) / steps
}

export function fillJumpHits(cue, interval) {
  const { hits, at, end } = cue
  if (cue.kind !== 'jump' || hits?.[0] !== at || !(interval >= 0.25)) return
  const result = [at]
  // 在已标点间等分填空，末点之后按绝对偏移计算，避免逐次舍入造成漂移。
  for (let i = 1; i <= hits.length; i++) {
    const from = hits[i - 1], to = hits[i]
    const steps = to === undefined ? Math.ceil((end - from) / interval) : Math.round((to - from) / interval)
    const step = to === undefined ? interval : (to - from) / steps
    for (let j = 1; j < steps; j++) {
      const t = Math.round((from + j * step) * 1000) / 1000
      if (t < end) result.push(t)
      if (result.length > 512) return
    }
    if (to !== undefined) result.push(to)
  }
  return result.length <= 512 ? result : undefined
}
