import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable, Writable } from 'node:stream'
import { finished } from 'node:stream/promises'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { editorApi } from './editor.mjs'
import { fillJumpHits, jumpInterval } from '../src/editor/jump-hits.mjs'
import { searchTracks, normalizeSearch } from '../src/editor/track-search.mjs'
import { DEFAULT_MEDIA_ORIGIN, recordingInfo } from './recordings.mjs'
import { sheetIssues, alertLabel, cuePoints, isIntervalKind, moveCue, pasteCue, ppphLabel, ppphRounds, ppphWord, regularKinds, singCueForLine } from '../src/editor/sheet-rules.mjs'
import { cueRanges, cueRuns } from '../src/cueRuns.mjs'
import { compileTrack } from './sheets.mjs'
import { renderSpecialNote } from '../src/editor/special-note.mjs'

test('特别说明渲染 Markdown，只允许 HTTP(S) 链接，禁用原始 HTML 和图片', () => {
  const html = renderSpecialNote('**先听**\n\n- [提示](https://example.com/)\n- [链接](javascript:alert(1))\n\n<img src=x> ![图](https://example.com/a.png)')
  assert.match(html, /<strong>先听<\/strong>/)
  assert.match(html, /<li><a href="https:\/\/example.com\/" target="_blank" rel="noopener noreferrer">提示<\/a>/)
  assert.doesNotMatch(html, /<img|href="javascript:/i)
  assert.equal(renderSpecialNote('  \n'), '')
})

const { calls } = JSON.parse(readFileSync(new URL('../source/locales/zh-CN.json', import.meta.url)))

test('粘贴整段 Call 对齐播放头与新歌词，保留相对落点，不更改原件', () => {
  const lines = [{ at: 1, text: 'A' }, { at: 5, text: 'B' }]
  const cue = { kind: 'reply', at: 1.123, end: 2.123, line: 1, label: 'Hi Hi', hits: [1.123, 1.444] }
  const copy = pasteCue(cue, 5.0004, lines, 6)
  assert.deepEqual(copy, { ...cue, at: 5, end: 6, line: 5, hits: [5, 5.321] })
  assert.equal(moveCue(cue, 5).line, 1)
  copy.hits[0] = 5.01
  assert.deepEqual(cue.hits, [1.123, 1.444])
  assert.equal(pasteCue(cue, 5.001, lines, 6), undefined)
  const tap = { kind: 'tap', at: 7, end: 8, line: 5, label: '前挥' }
  assert.deepEqual(pasteCue(tap, 0, lines, 9), { ...tap, at: 0, end: 1, line: 1 })
  const duplicate = pasteCue(cue, cue.at, lines, 6)
  assert.ok(sheetIssues({ sections: [{ at: 1, name: 'A' }], cues: [cue, duplicate] }, lines, 6, calls)
    .some(issue => issue.message.includes('重叠')))
})

async function editorFixture(t, cues, review, fetcher = () => assert.fail('不应读取远端录音')) {
  const folder = mkdtempSync(join(tmpdir(), 'sekaicaller-editor-'))
  const root = pathToFileURL(folder + '/')
  const assets = join(folder, 'assets')
  const dirs = ['assets', 'source', 'source/locales', 'source/tracks', 'source/tracks/pjsk-1_Fixture']
  const written = []
  t.after(() => {
    for (const name of readdirSync(assets)) unlinkSync(join(assets, name))
    for (const file of written.reverse()) unlinkSync(file)
    for (const dir of dirs.toReversed()) rmdirSync(new URL(dir, root))
    rmdirSync(root)
  })
  for (const dir of dirs) mkdirSync(new URL(dir, root))
  const write = (path, content) => {
    const file = new URL(path, root)
    writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content))
    written.push(file)
    return file
  }
  const recording = Buffer.alloc(128)
  for (const [at, length, type] of [[0,20,'ftyp'], [20,36,'moov'], [28,28,'mvhd'], [56,72,'mdat']]) {
    recording.writeUInt32BE(length, at)
    recording.write(type, at + 4)
  }
  recording.writeUInt32BE(1000, 48)
  recording.writeUInt32BE(12000, 52)
  const track = { id: 'pjsk-1', file: 'pjsk-1_Fixture.m4a', ...recordingInfo(recording) }
  write('source/site.json', {
    defaultTrack: track.id, defaultLocale: 'zh-CN', tracks: [track],
    teams: { ln: ['Leo/need', 'L/n'], other: ['Other', 'Other'] },
  })
  write('source/catalog.json', { songs: [
    { id: track.id, gameId: 1, title: 'Fixture', artist: 'Test', aliases: ['测试'], units: ['ln', 'other'] },
    { id: 'pjsk-2', gameId: 2, title: '待补', artist: 'Test', aliases: [], units: ['ln'] },
  ] })
  write('source/locales/zh-CN.json', { calls, other: '其他' })
  const dir = dirs.at(-1) + '/'
  const raw = JSON.stringify({ sections: [{ at: 0, name: '起段' }], cues }) + '\n'
  const blindFile = write(dir + 'blind.json', raw)
  write(dir + 'lyrics.lrc', '[00:00.000] First\n[00:04.000] Second\n[00:08.000] Third\n')
  write(dir + 'references.json', {
    songId: track.id, date: '2026-01-01', lyrics: 'fixture', recording: 'fixture',
    draft: [], check: [{ id: 'known', url: 'https://example.com/', note: 'fixture' }],
  })
  const draftSha256 = createHash('sha256').update(raw).digest('hex')
  const reviewFile = write(dir + 'review.json', { draftSha256, ...review })

  let handler
  function restart() {
    editorApi(root, { fetcher, env: {} }).configureServer({ middlewares: { use(fn) { handler = fn } } })
  }
  restart()
  const server = createServer((req, res) => handler(req, res, () => res.writeHead(404).end()))
  t.after(() => server.close())
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const host = '127.0.0.1:' + server.address().port
  const path = '/__editor/tracks/' + track.id
  let offline = false
  async function request(options = {}) {
    if (!offline) {
      try {
        return await fetch('http://' + host + path, options)
      } catch (error) {
        if (error.cause?.syscall !== 'connect' || error.cause.code !== 'EACCES') throw error
        t.diagnostic('当前环境禁止本机回环连接，改用进程内调谱中间件')
        offline = true
      }
    }
    return invoke(path, options)
  }
  // Exercise both JSON responses and streamed files without requiring loopback access.
  async function invoke(url, options = {}) {
    const req = Readable.from(options.body ? [Buffer.from(options.body)] : [])
    req.url = url
    req.method = options.method ?? 'GET'
    req.headers = { host, ...Object.fromEntries(new Headers(options.headers)) }
    const chunks = []
    const res = new Writable({ write(chunk, _, done) { chunks.push(chunk); done() } })
    let init
    res.writeHead = (status, headers) => {
      init = { status, headers }
      return res
    }
    await handler(req, res, () => assert.fail('未匹配调谱接口'))
    await finished(res)
    return new Response(chunks.length ? Buffer.concat(chunks) : null, init)
  }
  const put = (revision, rows, specialNote) => request({
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ revision, rows, note: '对准鼓声', specialNote }),
  })
  const audio = options => invoke(path + '/audio', options)
  const list = () => invoke('/__editor/tracks')
  const file = join(assets, track.file)
  return { root, track, raw, blindFile, draftSha256, reviewFile, request, put, audio, list, recording, assets, file, restart }
}

test('调谱台仅列出已登记曲目，搜索使用曲库信息且不读取录音', async t => {
  const { list, assets } = await editorFixture(t, [], { changes: [] })
  const { defaultId, tracks } = await (await list()).json()
  assert.equal(defaultId, 'pjsk-1')
  assert.deepEqual(tracks.map(s => s.id), [defaultId])
  assert.deepEqual(tracks[0].units, ['L/n', '其他'])
  for (const query of ['Fixture', '测试 TEST', 'Leo Need', 'L/n', 'Leo / need 测试', '其他', 'ＰＪＳＫ－１']) {
    assert.deepEqual(searchTracks(tracks, query), tracks, query)
  }
  assert.deepEqual(readdirSync(assets), [])
})

test('调谱台搜索兼容宽窄字符、假名与标点，编号与完整匹配优先，同级保留清单顺序', () => {
  const song = { id: 'pjsk-368', title: 'アイムマイン', artist: 'halyosy', aliases: ['我是我的', 'I’m Mine'], teams: ['VIRTUAL SINGER'], units: ['VS'] }
  const tracks = [
    { ...song, id: 'pjsk-136', title: 'Xマイン', artist: 'Test', aliases: [] },
    song,
    { ...song, id: 'pjsk-36', title: 'マイン', artist: 'Test', aliases: [] },
  ]
  const ids = query => searchTracks(tracks, query).map(s => s.id)
  assert.deepEqual(ids('  '), ['pjsk-136', 'pjsk-368', 'pjsk-36'])
  assert.deepEqual(ids('３６'), ['pjsk-36', 'pjsk-368', 'pjsk-136'])
  assert.deepEqual(ids('pjsk-36'), ['pjsk-36', 'pjsk-368'])
  assert.deepEqual(ids('まいん'), ['pjsk-36', 'pjsk-136', 'pjsk-368'])
  for (const query of ['ｱｲむﾏｲﾝ', "I'M MINE!", 'ＶＳ 我是', 'virtual  halyosy', 'pjsk-368 我']) {
    assert.deepEqual(ids(query), [song.id], query)
  }
  for (const query of ['P', 'HALYOSY MMJ', '！！！']) assert.deepEqual(ids(query), [], query)
  assert.equal(normalizeSearch(' ！ '), '!')
})

test('调谱台并发试听和波形只下载一次，校验后保存，重启后复用本地录音', async t => {
  const urls = []
  const { track, recording, request, audio, assets, file, restart } = await editorFixture(t, [], { changes: [] }, async url => {
    urls.push(url)
    return new Response(recording, { headers: { 'Content-Type': 'audio/mp4' } })
  })
  assert.equal((await request()).status, 200)
  assert.equal(urls.length, 0)
  const [wave, playback] = await Promise.all([audio(), audio({ headers: { Range: 'bytes=-12' } })])
  assert.equal(wave.status, 200)
  assert.deepEqual(Buffer.from(await wave.arrayBuffer()), recording)
  assert.equal(playback.status, 206)
  assert.equal(playback.headers.get('content-range'), 'bytes 116-127/128')
  assert.deepEqual(Buffer.from(await playback.arrayBuffer()), recording.subarray(-12))
  assert.deepEqual(readdirSync(assets), [track.file])
  assert.deepEqual(readFileSync(file), recording)
  restart()
  assert.deepEqual(Buffer.from(await (await audio()).arrayBuffer()), recording)
  assert.equal((await audio({ method: 'HEAD' })).headers.get('content-length'), '128')
  assert.equal((await audio({ headers: { Range: 'bytes=128-' } })).status, 416)
  assert.deepEqual(urls, [DEFAULT_MEDIA_ORIGIN + '/audio/' + track.sha256 + '/' + track.file])
})

test('调谱台拒绝跨站触发下载，已有本地文件大小错误时停止读取且不覆盖', async t => {
  let downloads = 0
  const { track, audio, assets, file } = await editorFixture(t, [], { changes: [] }, async () => {
    downloads++
    return new Response(null, { status: 404 })
  })
  assert.equal((await audio({ headers: { 'sec-fetch-site': 'cross-site' } })).status, 403)
  assert.deepEqual(readdirSync(assets), [])
  writeFileSync(file, 'local', { flag: 'wx' })
  assert.equal((await audio()).status, 409)
  assert.equal(readFileSync(file, 'utf8'), 'local')
  assert.deepEqual(readdirSync(assets), [track.file])
  assert.equal(downloads, 0)
})

test('调谱台拒绝损坏的线上录音，不留临时文件，仍可保存修订并重试下载', async t => {
  let attempts = 0
  const cues = [{ kind: 'reply', label: 'ハイ', line: 4, at: 4, end: 4.5 }]
  const { track, recording, request, audio, put, assets, file } = await editorFixture(t, cues, { changes: [] }, async () => {
    const bytes = Buffer.from(recording)
    if (++attempts === 1) bytes[100]++
    return new Response(bytes, { headers: { 'Content-Type': 'audio/mp4' } })
  })
  const failed = await audio()
  assert.equal(failed.status, 502)
  assert.match((await failed.json()).error, /校验失败/)
  assert.deepEqual(readdirSync(assets), [])
  const { revision, rows } = await (await request()).json()
  assert.equal((await put(revision, rows, '备注')).status, 200)
  assert.equal(attempts, 1)
  assert.deepEqual(Buffer.from(await (await audio()).arrayBuffer()), recording)
  assert.equal(attempts, 2)
  assert.deepEqual(readdirSync(assets), [track.file])
  assert.deepEqual(readFileSync(file), recording)
})

test('调谱台下载期间出现同名不同内容的录音，保留并发写入的版本且清理临时文件', async t => {
  const { track, recording, audio, assets, file } = await editorFixture(t, [], { changes: [] }, async () => {
    writeFileSync(file, concurrent, { flag: 'wx' })
    return new Response(recording, { headers: { 'Content-Type': 'audio/mp4' } })
  })
  const concurrent = Buffer.from(recording)
  concurrent[100]++
  const result = await audio()
  assert([409, 502].includes(result.status), '录音内容冲突时应停止此次读取')
  assert.deepEqual(readFileSync(file), concurrent)
  assert.deepEqual(readdirSync(assets), [track.file])
})

test('调谱台下载期间清单已换音源，拒绝将旧版本写入本地', async t => {
  const { root, recording, audio, assets } = await editorFixture(t, [], { changes: [] }, async () => {
    const manifest = new URL('source/site.json', root)
    const site = JSON.parse(readFileSync(manifest, 'utf8'))
    const replacement = Buffer.from(recording)
    replacement[100]++
    site.tracks[0].sha256 = recordingInfo(replacement).sha256
    writeFileSync(manifest, JSON.stringify(site))
    return new Response(recording, { headers: { 'Content-Type': 'audio/mp4' } })
  })
  assert.equal((await audio()).status, 409)
  assert.deepEqual(readdirSync(assets), [])
})

test('手工保存沿用冻结锚点和原引用，新增事件可编译，冲突不覆盖文件', async t => {
  const { root, track, raw, blindFile, draftSha256, reviewFile, request, put } = await editorFixture(t, [
    { kind: 'wave', label: '雨刷 ×2', line: 0, at: 1, end: 3, hits: [1, 2] },
    { kind: 'reply', label: 'ハイ', line: 4, at: 4, end: 4.5 },
  ], {
    sections: [{ at: 0, name: '序唱' }, { at: 4, name: '主歌 A1' }],
    changes: [{ at: 1, kind: 'wave', hits: [1, 2.1], basis: '原复核依据', refs: ['known'] }],
  })
  const initial = await (await request()).json()
  assert.equal(initial.references.check[0].id, 'known')
  assert.equal(initial.review.changes[0].basis, '原复核依据')
  assert.deepEqual(initial.sections.map(s => s.name), ['序唱', '主歌 A1'])
  const moved = { id: initial.rows[0].id, cue: { ...initial.rows[0].cue, at: 1.01, end: 3.01, hits: [1.01, 2.11] } }
  const addition = { id: 'added:' + randomUUID(), cue: { kind: 'reply', label: 'ハイ', line: 0, at: 2.11, end: 2.4 } }
  const response = await put(initial.revision, [moved, addition])
  const { revision, error, review: returned } = await response.json()
  assert.equal(response.status, 200, error)
  assert.notEqual(revision, initial.revision)
  const saved = readFileSync(reviewFile, 'utf8')
  const review = JSON.parse(saved)
  assert.deepEqual(returned, review)
  assert.equal(readFileSync(blindFile, 'utf8'), raw)
  assert.equal(review.draftSha256, draftSha256)
  assert.deepEqual(review.changes[0].refs, ['known'])
  assert.equal(review.changes[0].at, 1)
  assert.match(review.changes[0].basis, /原复核依据\n手工调谱：对准鼓声/)
  assert.equal(review.changes[1].remove, true)
  const compiled = compileTrack(track, 'pjsk-1_Fixture', calls, root)
  assert.deepEqual(compiled.draft.sections, [{ at: 0, name: '起段' }])
  assert.deepEqual(compiled.reviewed.sections, initial.sections)
  assert.deepEqual(compiled.reviewed.cues, [moved.cue, addition.cue])
  assert.equal((await put(initial.revision, initial.rows)).status, 409)
  const overlap = { id: 'added:' + randomUUID(), cue: { kind: 'wave', line: 0, label: '雨刷', at: 2, end: 3, hits: [2] } }
  const invalid = await put(revision, [moved, addition, overlap])
  assert.equal(invalid.status, 422)
  assert.match((await invalid.json()).issues[0].message, /同轨/)
  assert.equal(readFileSync(reviewFile, 'utf8'), saved)

  const rows = [moved, addition]
  const specialNote = '**末副歌**\n\n- 先听领唱'
  assert.equal((await put(revision, rows, {})).status, 400)
  const updated = await (await put(revision, rows, specialNote)).json()
  assert.deepEqual(updated.review, { ...review, specialNote })
  assert.equal((await put(revision, rows, '')).status, 409)
  const reopened = await (await request()).json()
  assert.deepEqual(reopened.review, updated.review)
  assert.deepEqual(reopened.references, initial.references)
  const published = compileTrack(track, 'pjsk-1_Fixture', calls, root)
  assert.deepEqual(published, { ...compiled, specialNoteHtml: renderSpecialNote(specialNote) })
  assert.doesNotMatch(JSON.stringify(published), /原复核依据|known|example\.com|draftSha256/)
  assert.deepEqual((await (await put(updated.revision, rows)).json()).review, updated.review)
  const cleared = await (await put(updated.revision, rows, '  \n')).json()
  assert.deepEqual(cleared.review, review)
  assert.equal('specialNoteHtml' in compileTrack(track, 'pjsk-1_Fixture', calls, root), false)

  writeFileSync(reviewFile, JSON.stringify({ draftSha256, changes: [], specialNote }))
  const noteOnly = compileTrack(track, 'pjsk-1_Fixture', calls, root)
  assert.equal(noteOnly.reviewed, undefined)
  assert.equal(noteOnly.specialNoteHtml, published.specialNoteHtml)
})

test('整句跟唱保留原词和毫秒边界，跳过无词行，最后一句到曲终', () => {
  const lines = [
    { at: 1.125, text: '原词 (A B)！' },
    { at: 4.237, text: '♪' },
    { at: 5.19, text: '原词 (A B)！' },
  ]
  const sing = i => singCueForLine(lines, i, 8.753)
  for (const i of [-1, 1, 3]) assert.equal(sing(i), undefined)
  assert.equal(singCueForLine([{ at: 1, text: '  ' }], 0, 2), undefined)
  assert.deepEqual(sing(0), { kind: 'sing', label: lines[0].text, line: 1.125, at: 1.125, end: 4.237 })
  assert.deepEqual(sing(2), { kind: 'sing', label: lines[2].text, line: 5.19, at: 5.19, end: 8.753 })
})

test('整句跟唱可与手势共存，换型清除旧落点，重叠声部不能保存', async t => {
  const { request, put, track, root } = await editorFixture(t, [
    { kind: 'tap', label: '前挥', line: 0, at: 0, end: 6 },
    { kind: 'reply', label: 'A B', line: 4, at: 4.5, end: 6, hits: [4.5, 5] },
  ], { changes: [] })
  const { revision, lines, rows, duration } = await (await request()).json()
  const added = { id: 'added:' + randomUUID(), cue: singCueForLine(lines, 0, duration) }
  const converted = { id: rows[1].id, cue: singCueForLine(lines, 1, duration) }
  const conflict = await put(revision, [...rows, { ...added, cue: converted.cue }])
  assert.equal(conflict.status, 422)
  assert.match((await conflict.json()).issues[0].message, /同轨/)
  const saved = await put(revision, [rows[0], added, converted])
  assert.equal(saved.status, 200)
  assert.equal((await saved.json()).review.changes[0].set.hits, null)
  const compiled = compileTrack(track, 'pjsk-1_Fixture', calls, root)
  assert.deepEqual(compiled.reviewed.cues, [rows[0].cue, added.cue, converted.cue])
})

test('调谱和发布只显示区间，旧稿改里跳仍继承落点，移动区间只修订选中行', async t => {
  const refs = ['known']
  const { root, track, raw, blindFile, request, put } = await editorFixture(t, [
    { kind: 'hit', label: '里打 ×2', line: 0, at: 1, end: 3, hits: [1, 2] },
    { kind: 'tap', label: '前挥 ×2', line: 4, at: 4, end: 6, hits: [4, 5] },
    { kind: 'raise', label: '上升气流', line: 8, at: 8, end: 10 },
  ], {
    changes: [
      { at: 1, kind: 'hit', set: { kind: 'jump', label: '里跳 ×2' }, basis: '核过两声', refs },
      { at: 4, kind: 'tap', set: { end: 6.1 }, basis: '核过收势', refs },
    ],
    additions: [{ id: randomUUID(), basis: '补前挥', refs,
      cue: { kind: 'tap', label: '前挥 ×2', line: 4, at: 6.5, end: 7.9, hits: [6.5, 7.5] } }],
  })
  const open = async () => (await request()).json()
  const compile = () => compileTrack(track, 'pjsk-1_Fixture', calls, root)
  const initial = await open()
  const { draft, reviewed } = compile()
  assert.deepEqual(draft.cues[0], { kind: 'hit', label: '里打', line: 0, at: 1, end: 3 })
  assert.deepEqual(reviewed.cues[0], { kind: 'jump', label: '里跳 ×2', line: 0, at: 1, end: 3, hits: [1, 2] })
  assert.deepEqual(reviewed.cues[1], { kind: 'tap', label: '前挥', line: 4, at: 4, end: 6.1 })
  assert.deepEqual(initial.rows.map(r => r.cue), reviewed.cues)
  assert.deepEqual(initial.rows.flatMap(r => cuePoints(r.cue)), [1, 2])
  assert.equal((await (await put(initial.revision, initial.rows)).json()).revision, initial.revision)

  const rows = structuredClone(initial.rows)
  rows[1].cue.at = 4.2
  rows.push({ id: 'added:' + randomUUID(), cue: { kind: 'raise', label: '上升气流', line: 8, at: 10, end: 11 } })
  assert.equal((await put(initial.revision, rows)).status, 200)
  const reopened = await open()
  assert.deepEqual(reopened.rows, rows)
  assert.deepEqual(reopened.review.changes[0], initial.review.changes[0])
  assert.deepEqual(reopened.review.changes[1].set, { at: 4.2, end: 6.1, label: '前挥', hits: null })
  assert.deepEqual(reopened.review.changes[1].refs, refs)
  assert.deepEqual(reopened.review.additions[0], initial.review.additions[0])
  assert.deepEqual(compile().reviewed.cues, rows.map(r => r.cue))
  assert.equal(readFileSync(blindFile, 'utf8'), raw)
})

test('里跳用选区波形估算间隔，首点定相位，半速与倍速均不越过收尾', () => {
  const cue = { kind: 'jump', at: 2.025, end: 8.025, hits: [2.025] }
  const peaks = new Float32Array(12 * 200 * 3)
  for (let i = 0; i < 2400; i++) {
    const inside = i >= 405 && i < 1605
    if (inside ? (i - 405) % 60 === 0 : i % 80 === 0) peaks[i * 3 + 2] = inside ? 0.2 : 1
  }
  const interval = jumpInterval(cue, peaks, 12)
  assert.equal(interval, 0.6)
  assert.deepEqual(fillJumpHits(cue, interval * 2), [2.025, 3.225, 4.425, 5.625, 6.825])
  assert.equal(fillJumpHits(cue, interval / 2).length, 20)
  assert.deepEqual(cue.hits, [2.025])
  // 每隔一个重音更强，最后一声到收尾还有半个慢速间隔。
  for (let i = 405; i < 1605; i += 240) peaks[i * 3 + 2] = 1
  assert.equal(jumpInterval({ ...cue, end: 7.425 }, peaks, 12), 1.2)
})

test('里跳补点优先保留手调时间，补齐整倍空档后沿用平均间隔，重复操作不加点', async t => {
  const cue = { kind: 'jump', label: '里跳', line: 0, at: 1, end: 5.201, hits: [1, 1.701, 3.1] }
  const { request, put, track, root } = await editorFixture(t, [cue], { changes: [] })
  const { revision, rows } = await (await request()).json()
  const hits = fillJumpHits(cue, jumpInterval(cue))
  assert.deepEqual(hits, [1, 1.701, 2.401, 3.1, 3.8, 4.5, 5.2])
  assert.deepEqual(cue.hits, [1, 1.701, 3.1])
  const updated = { ...cue, hits, label: '里跳 ×7' }
  assert.deepEqual(fillJumpHits(updated, jumpInterval(updated)), hits)
  assert.equal((await put(revision, [{ id: rows[0].id, cue: updated }])).status, 200)
  assert.deepEqual(compileTrack(track, 'pjsk-1_Fixture', calls, root).reviewed.cues, [updated])
})

test('波形缺失、静音、片段太短或手调节奏不稳时不猜拍，补点遵守保存上限', () => {
  const cue = { kind: 'jump', at: 1, end: 8, hits: [1] }
  assert.equal(jumpInterval(cue, undefined, 8), undefined)
  const peaks = new Float32Array(8 * 200 * 3)
  assert.equal(jumpInterval(cue, peaks, 8), undefined)
  for (let i = 0; i < 1600; i += 80) peaks[i * 3 + 2] = 1
  assert.equal(jumpInterval({ ...cue, end: 1.4 }, peaks, 8), undefined)
  assert.equal(jumpInterval({ ...cue, hits: [1, 1.7, 2.65] }, peaks, 8), undefined)
  assert.equal(jumpInterval({ ...cue, hits: [1, 2.2] }, peaks, 8).toFixed(3), '1.200')
  assert.equal(fillJumpHits({ ...cue, kind: 'clap' }, 0.6), undefined)
  assert.equal(fillJumpHits({ ...cue, end: 257 }, 0.5).length, 512)
  assert.equal(fillJumpHits({ ...cue, end: 258 }, 0.5), undefined)
})

test('四种无声基础手势不产生提示点，里跳必须逐击，单声回应保留起点', () => {
  const issues = cue => sheetIssues({ sections: [{ at: 0, name: 'A' }], cues: [cue] }, [{ at: 0, text: '♪' }], 4, calls)
  const timing = { line: 0, at: 1, end: 3 }
  for (const kind of ['hit', 'tap', 'fast', 'raise']) {
    const cue = { ...timing, kind, label: calls[kind][0] }
    assert.deepEqual(issues(cue), [])
    assert.deepEqual(cuePoints(cue), [])
    assert.deepEqual(cuePoints({ ...cue, hits: [1, 2] }), [])
    assert(issues({ ...cue, hits: [1] }).length)
    assert(issues({ ...cue, label: cue.label + ' ×2' }).length)
  }
  const jump = { ...timing, kind: 'jump', label: '里跳 ×2' }
  for (const hits of [undefined, [], [1], [1.1, 2], [1, 3]]) assert(issues({ ...jump, hits }).length)
  assert.deepEqual(issues({ ...jump, hits: [1, 2] }), [])
  assert.deepEqual(cuePoints({ ...timing, kind: 'reply', label: 'Yeah' }), [1])
})

test('PPPH 每轮只记拖声起点和上击 Hai，拒绝旧的四点一轮', () => {
  const issues = (hits, label = 'PPPH ×1') => sheetIssues({
    sections: [{ at: 0, name: 'B' }],
    cues: [{ at: 1, end: 5, line: 0, kind: 'ppph', label, hits }],
  }, [{ at: 0, text: '♪' }], 5, calls)
  assert.deepEqual(issues([1, 2.5]), [])
  assert.deepEqual(issues([1, 2.5, 3, 4.5], 'PPPH ×2'), [])
  for (const hits of [[], [1], [1, 2.5, 3], [1, 2, 2.5, 3], [1.5, 2], [1, 1], [1, 5]])
    assert(issues(hits).length)
  assert(issues([1, 2.5], 'PPPH').length)
  assert(issues([1, 2.5], 'PPPH ×2').length)
})

test('PPPH 上击后才计数，连续两条分别保留标记和轮数', () => {
  assert.deepEqual([0, 1, 2, 3].map(ppphWord), ['wu', 'hai', 'wu', 'hai'])
  assert.deepEqual([0, 1, 2, 3, 4].map(ppphRounds), [0, 0, 1, 1, 2])
  assert.equal(ppphLabel(12), 'PPPH ×6')
  const cues = [0, 2].map(at => ({
    line: at, at, end: at + 2, label: 'PPPH ×1', kind: 'ppph', hits: [at, at + 1.5],
  }))
  assert.deepEqual(cueRuns(cues), cues)
})

test('完整警报含起喊、Se-no 和两长四短，逐声标八个落点', () => {
  const issues = (label, hits) => sheetIssues({
    sections: [{ at: 0, name: 'B' }],
    cues: [{ at: 0, end: 5, line: 0, kind: 'alert', label, hits }],
  }, [{ at: 0, text: '♪' }], 5, { alert: ['警报', '领喊'] })
  const points = [0, 0.6, 1.2, 1.8, 2.4, 2.7, 3, 3.3]
  assert.deepEqual(issues(alertLabel, points), [])
  assert(issues('せーの', points).length)
  assert(issues(alertLabel, points.slice(0, 7)).length)
  assert(issues(alertLabel, [0.1, ...points.slice(1)]).length)
})

test('同句常规动作互斥，警报同时占用手声两轨，跟唱和回应可以配手势', () => {
  const lines = [{ at: 0, text: '歌' }, { at: 1, text: '♪' }]
  const issues = (...cues) => sheetIssues({ sections: [{ at: 0, name: 'A' }], cues }, lines, 8, calls)
  const alert = { kind: 'alert', line: 0, at: 1, end: 6, label: alertLabel, hits: [1, 1.5, 2, 3, 4, 4.5, 5, 5.5] }
  for (const kind of regularKinds) {
    const move = { kind, line: 0, at: 0, end: 1, label: calls[kind][0], hits: isIntervalKind(kind) ? undefined : [0] }
    for (const other of [...regularKinds, 'ppph', 'wave', 'clap', 'choreo', 'special', 'alert']) {
      if (other === kind) continue
      const next = other === 'alert' ? alert : { kind: other, line: 0, at: 1, end: 6,
        label: calls[other][0] + (isIntervalKind(other) ? '' : ' ×1'),
        hits: isIntervalKind(other) ? undefined : other === 'ppph' ? [1, 4] : [1] }
      assert.match(issues(move, next)[0].message, /同一句/)
      assert.deepEqual(issues(move, { ...next, line: 1 }), [])
    }
    assert.match(issues({ ...move, end: 2 }, { ...alert, line: 1 })[0].message, /重叠/)
    assert.match(issues(alert, { ...move, line: 1, at: 2, end: 3, hits: [2] })[0].message, /重叠/)
    for (const voice of ['sing', 'reply']) {
      const call = { kind: voice, line: 0, at: 0, end: 2, label: '歌' }
      assert.deepEqual(issues(move, call), [])
      assert.match(issues(call, alert)[0].message, /重叠/)
    }
  }
})

test('无落点区间合并延续行，短尾不占下一句，穿插回应和换手保留各自提示', () => {
  const lines = [0, 2, 4, 6, 8].map(at => ({ at, text: '歌' }))
  const runs = cueRuns([
    { kind: 'tap', line: 0, at: 0.1, end: 2, label: '前挥' },
    { kind: 'reply', line: 0, at: 1, end: 1.3, label: 'Y' },
    { kind: 'tap', line: 2, at: 2, end: 4.1, label: '前挥' },
    { kind: 'tap', line: 6, at: 6, end: 8.2, label: '前挥' },
    { kind: 'jump', line: 8, at: 8.2, end: 10, label: '里跳', hits: [8.2, 9.2] },
  ])
  assert.deepEqual(runs.flatMap(cuePoints), [1, 8.2, 9.2])
  assert.deepEqual(cueRanges(runs, lines, [{ at: 0 }]).map(r => [r.first, r.last, r.showLabel]),
    [[0, 1, true], [0, 0, true], [3, 3, false], [4, 4, true]])
})

test('同句变速只标一次，换手截断延续线，跟唱和回应的高亮止于下一行', () => {
  const lines = [0, 2, 4, 6].map(at => ({ at, text: '歌' }))
  const cues = [
    { kind: 'tap', line: 0, at: 0, end: 1, hits: [0, 0.5], label: '前挥' },
    { kind: 'sing', line: 0, at: 0.5, end: 2.5, label: '歌' },
    { kind: 'tap', line: 0, at: 1.4, end: 4.5, hits: [1.4, 2.8, 4.2], label: '前挥' },
    { kind: 'reply', line: 2, at: 3, end: 5, label: 'A B', hits: [3, 4.2] },
    { kind: 'clap', line: 4, at: 4.6, end: 7, hits: [4.6, 6.2], label: '拍手 ×2' },
  ]
  const runs = cueRuns(cues)
  assert.deepEqual(cueRanges(runs, lines, [{ at: 0 }]), [
    { first: 0, last: 1, until: 4.5, showLabel: true }, { first: 0, last: 0, until: 2, showLabel: true },
    { first: 1, last: 1, until: 4, showLabel: true }, { first: 2, last: 3, until: 7, showLabel: true },
  ])
  assert.deepEqual(runs[0].hits, [0, 0.5, 1.4, 2.8, 4.2])
  assert.equal(cues[3].end, 5)
})

test('同段常规动作变速、停拍和穿插声部不重标，换手或进入新段后再提示', () => {
  const lines = Array.from({ length: 10 }, (_, at) => ({ at, text: '♪' }))
  const sections = [0, 6, 8].map(at => ({ at, name: String(at) }))
  for (const kind of regularKinds) {
    const move = (at, step) => ({ kind, at, line: at, hits: [at, at + step], end: at + step + 0.1, label: kind })
    const runs = cueRuns([
      move(0, 0.828), { kind: 'reply', at: 1, line: 1, end: 1.5, label: '声' },
      move(2, 0.414), { ...move(3, 0.5), kind: 'clap' },
      move(4, 0.5), move(6, 0.75), move(7, 1.2), move(9, 0.3),
    ])
    const ranges = cueRanges(runs, lines, sections)
    assert.deepEqual(ranges.map(r => r.showLabel), [true, true, false, true, true, true, false, false])
    assert.equal(ranges[0].last, 0)
    assert.equal(ranges[6].last, 8)
  }
})

test('连续同型动作跨过回应合并，停拍或换势保留独立时间区间，原始落点不变', () => {
  const move = (at, kind = 'tap') => ({ kind, line: at, at, end: at + 1.2, label: '动作 ×2', hits: [at, at + 1] })
  const reply = { kind: 'reply', at: 1, line: 0, end: 2, label: '応援' }
  const original = [move(0), reply, move(2), move(6), move(8, 'hit'), move(10, 'raise'), move(11.2, 'raise')]
  const copy = structuredClone(original)
  const runs = cueRuns(original)
  assert.deepEqual(runs.map(c => c.kind), ['tap', 'reply', 'tap', 'hit', 'raise'])
  assert.deepEqual(runs[0].hits, [0, 1, 2, 3])
  assert.equal(runs[0].end, 3.2)
  assert.equal(runs[0].label, '动作')
  assert.deepEqual(original, copy)
})
