import assert from 'node:assert/strict'
import {readFileSync,existsSync,readdirSync} from 'node:fs'
import {assetStem} from './asset-name.mjs'
import {playbackSource} from './recordings.mjs'
import {renderSpecialNote} from '../src/editor/special-note.mjs'
import {cuePoints, isIntervalKind, ppphWord, regularKinds, usesHands} from '../src/editor/sheet-rules.mjs'
import {cueRanges, cueRuns} from '../src/cueRuns.mjs'
const local=f=>new URL('../'+f,import.meta.url)
const read=f=>readFileSync(local(f),'utf8')
const config=JSON.parse(read('source/site.json'))
const catalog=JSON.parse(read('dist/data/catalog.json'))
const {shows,songs,site,dictionaries,available}=catalog
assert.deepEqual(available,config.tracks.map(t=>t.id))
assert(!('rehearsals' in catalog))
const songsById=new Map(songs.map(x=>[x.id,x]))
assert.equal(songsById.size,songs.length)
assert.equal(new Set(shows.map(x=>x.id)).size,shows.length)
const base=dictionaries[site.defaultLocale]
const settings = catalog.cueSfx.defaults.cues
for(const kinds of Object.values(site.callGroups)){
  assert(kinds.length && kinds.every(kind=>Object.hasOwn(settings,kind)), '应援大类包含未知类型或为空')
}
assert.deepEqual(Object.keys(settings), Object.keys(base.calls))
assert.deepEqual(Object.keys(catalog.hitTimeline.kinds).sort(), Object.keys(settings).filter(k=>!isIntervalKind(k)).sort())
const hitColor = kind => catalog.hitTimeline.kinds[kind].color ?? catalog.hitTimeline.defaultHit.color
const groups = [['jump'], ['ppph','alert'], ['choreo','wave'], ['special'], ['sing','reply']]
for(const group of groups) assert.equal(new Set(group.map(hitColor)).size,1)
assert.equal(new Set(groups.map(([kind])=>hitColor(kind))).size,groups.length)
for (const [kind, value] of Object.entries(settings)) {
  assert.equal(value.visible, kind !== 'alert')
  assert.equal(value.sound, ['jump','ppph','wave','clap'].includes(kind) ? true : null)
  if (isIntervalKind(kind)) assert(!Object.hasOwn(catalog.cueSfx.voices,kind))
}
for(const [locale,d] of Object.entries(dictionaries)){
  for(const [k,value] of Object.entries(base)){
    assert(d[k],locale+' 缺少界面词条 '+k)
    if(typeof value==='string'){
      assert.equal(typeof d[k],'string',locale+' 界面词条应为字符串 '+k)
      assert.deepEqual(d[k].match(/\{n\}/g),value.match(/\{n\}/g),locale+' 占位符不匹配 '+k)
    }
  }
  for(const key of Object.keys(site.callGroups))assert(d['group.'+key],key+' 缺少应援大类名称')
  assert.deepEqual(Object.keys(d.calls).sort(),Object.keys(base.calls).sort())
  assert.equal(typeof d.sectionTitle,'string')
  assert.equal(typeof d.sections,'object')
  for(const pair of Object.values(d.calls))assert(pair.length===2&&pair.every(Boolean))
}
for(const s of songs){
  if(!available.includes(s.id))assert.deepEqual(s.callGroups,[],s.id+' 待补曲目不应有应援大类')
  assert(s.title&&s.artist&&s.units.length&&Array.isArray(s.aliases))
  assert(s.units.every(k=>site.teams[k]))
  assert(/^[a-z0-9-]+$/.test(s.id))
  const img=readFileSync(local('dist/'+s.cover))
  assert.equal(img.toString('ascii',8,12),'WEBP')
}
for(const s of shows){
  assert(/^[a-z0-9-]+$/.test(s.id)&&site.series[s.series]&&s.entries.length)
  assert(/^https:\/\//.test(s.source)&&base[s.city]&&base[s.slot],s.id)
  assert(Number.isInteger(s.edition)||/^\d{4}$/.test(s.edition),s.id)
  if(s.unit)assert(site.teams[s.unit])
  if(s.times){
    assert(s.times.length && s.times.every(t=>/^([01]\d|2[0-3]):[0-5]\d$/.test(t)),s.id)
    assert.deepEqual(s.times,[...new Set(s.times)].sort(),s.id)
  }
  s.entries.forEach((e,i)=>{
    assert.equal(e.no,i+1)
    assert.equal(typeof e.encore,'boolean')
    if('songId' in e)assert(songsById.has(e.songId)&&!('title' in e),s.id+' #'+e.no)
    else assert(typeof e.title==='string'&&e.title.trim(),s.id+' #'+e.no)
    if(i&&s.entries[i-1].encore)assert(e.encore)
  })
}
const bundles=Array.from(read('dist/index.html').matchAll(/(?:src|href)="\.\/(assets\/[^"]+\.(?:js|css))"/g),m=>m[1])
for(const ext of ['.js','.css'])assert(bundles.some(f=>f.endsWith(ext)),'缺少前端入口 '+ext)
const files=[...bundles,'index.html','assets/mark.svg','data/catalog.json',...songs.map(s=>s.cover)]
for(const unit of site.home.units){
  for(const suffix of ['','-logo']){
    const path=`assets/stage/${unit}${suffix}.webp`
    assert.equal(readFileSync(local('dist/'+path)).toString('ascii',8,12),'WEBP',path)
    files.push(path)
  }
}
for(const poster of new Set(shows.map(s=>s.poster))){
  assert.equal(readFileSync(local('dist/'+poster)).toString('ascii',8,12),'WEBP',poster)
  files.push(poster)
}
for (const word of ['hai','wu']) {
  const path = 'assets/sfx/'+word+'.wav'
  const wav = readFileSync(local('dist/'+path))
  assert.equal(wav.toString('ascii',8,12),'WAVE')
  assert.deepEqual(wav,readFileSync(local(path)))
  files.push(path)
}
for(const id of available){
  assert(songsById.has(id))
  const f='data/'+id+'.json'
  files.push(f)
  const {draft,reviewed,lines,duration,source:deployed,specialNoteHtml}=JSON.parse(read('dist/'+f))
  const checkRomaji=(text,romaji=[],context)=>{
    let offset=0
    const checkGap=end=>assert(!/[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}]/u.test(text.slice(offset,end)),id+' 缺少罗马音 '+context+' '+text)
    for(const [start,end,reading] of romaji){
      assert(Number.isInteger(start)&&Number.isInteger(end)&&offset<=start&&start<end&&end<=text.length,id+' 注音范围错误 '+context+' '+text)
      assert(/^[a-z']+$/.test(reading),id+' 注音格式错误 '+context+' '+reading)
      checkGap(start)
      offset=end
    }
    checkGap(text.length)
  }
  for(const {text,romaji=[]} of lines)checkRomaji(text,romaji,'line')
  for(const sheet of [draft,reviewed].filter(Boolean)){
    for(const c of sheet.cues){
      if(c.kind==='reply'||c.kind==='sing')checkRomaji(c.label,c.romaji ?? [],c.kind)
    }
  }
  const revision=JSON.parse(read('source/tracks/'+encodeURIComponent(assetStem(songsById.get(id)))+'/review.json'))
  assert.equal(Boolean(reviewed),Boolean(revision.sections||revision.changes.length||revision.additions?.length),id+' 修订谱面输出不符')
  assert.equal(specialNoteHtml,renderSpecialNote(revision.specialNote ?? '') || undefined,id+' 特别说明输出不符')
  for(const sheet of [draft,reviewed].filter(Boolean)){
    for(const locale of site.locales.filter(k=>k!==site.defaultLocale)){
      for(const s of sheet.sections)assert(dictionaries[locale].sections[s.name],id+' 缺少段落翻译 '+s.name)
    }
    for(const spoken of [true,false]){
      const cues=sheet.cues.filter(c=>spoken===['sing','reply','alert'].includes(c.kind))
      cues.sort((a,b)=>a.at-b.at)
      for(const [i,c] of cues.entries()){
        assert(lines.some(l=>l.at===c.line))
        if(i)assert(cues[i-1].end<=c.at,'同轨重叠 '+c.at)
        assert(c.end<=duration)
        if(isIntervalKind(c.kind)){
          assert(!Object.hasOwn(c,'hits') && !/ ×\d+$/.test(c.label), id+' 区间手势不应附落点或次数 '+c.at)
          assert.deepEqual(cuePoints(c),[])
        }else if(!spoken){
          assert(c.hits?.length && c.hits[0]===c.at)
        }
      }
    }
  }
  const {cues,sections} = reviewed ?? draft
  const runs = cueRuns(cues.filter(c => settings[c.kind].visible))
  const ranges = cueRanges(runs, lines, sections)
  const boundaries = new Set(sections.map(s => s.at))
  const gestures = new Map()
  for (const [index, {kind}] of runs.entries()) {
    if (!usesHands(kind)) continue
    const {first,last,showLabel} = ranges[index]
    for (let i = first; i <= last; i++) {
      gestures.set(i, {kind, named: i === first ? showLabel : boundaries.has(lines[i].at)})
    }
  }
  let previous
  for (const [i, {at}] of lines.entries()) {
    if (boundaries.has(at)) previous = undefined
    const gesture = gestures.get(i)
    if (!gesture) continue
    if (regularKinds.includes(gesture.kind))
      assert.equal(gesture.named, gesture.kind !== previous, id+' 常规动作名称重复或缺失 '+at)
    previous = gesture.kind
  }
  const expectedGroups = Object.keys(site.callGroups).filter(key=>cues.some(c=>site.callGroups[key].includes(c.kind)))
  assert.deepEqual(songsById.get(id).callGroups,expectedGroups,id+' 应援大类与生效谱面不符')
  const builtIn = new Set(cues.flatMap(c => c.kind === 'jump' ? c.hits :
    c.kind === 'ppph' ? c.hits.filter((_,i) => ppphWord(i) === 'hai') : []))
  for (const c of cues.filter(c => c.kind === 'reply')) {
    c.label.split(' ').forEach((word,i) => {
      if (/^(ハイ|はい|Hai)[!！]?$/i.test(word)) assert(!builtIn.has(c.hits?.[i] ?? c.at), id+' 重复标注 Hai '+c.at)
    })
  }
  if(id==='pjsk-368'){
    assert.equal(lines[0].romaji.map(r=>r[2]).join(' '),'mirai o soujuu dekiru no wa')
    assert(lines[1].romaji.some(([a,b,r])=>lines[1].text.slice(a,b)==='一人'&&r==='hitori'))
    assert.deepEqual([lines.length,draft.sections.length,draft.cues.length],[84,17,72])
    const refs=shows.flatMap(s=>s.entries.filter(e=>e.songId===id).map(e=>[s.id,e.no]))
    for(const [show,n] of [['cl3-tokyo-day',23],['cl3-tokyo-night',23],['cl4-tokyo-day',1],['cl4-tokyo-night',1]]){
      assert(refs.some(([k,i])=>k===show&&i===n))
    }
  }
  assert(!/"(?:basis|refs|notes|evidence|draftSha256|references|review|specialNote)"\s*:|iOFCa8N7eZY/.test(read('dist/'+f)))
  const recording=config.tracks.find(t=>t.id===id)
  assert.equal(deployed,playbackSource(recording),id+' 发布音频地址不符')
  assert.equal(duration,recording.duration,id+' 发布音频时长不符')
}
const deployedFiles=readdirSync(local('dist/'),{recursive:true,withFileTypes:true})
assert(!deployedFiles.some(f=>f.isSymbolicLink()))
for(const f of files)assert(existsSync(local('dist/'+f)))
assert.equal(deployedFiles.filter(f=>f.isFile()).length,new Set(files).size)
// The public lesson is also cited in private track notes. Only allow it in the guide.
assert.equal(site.guideLinks.youtube, 'https://www.youtube.com/watch?v=iOFCa8N7eZY')
for(const key of ['youtube','bilibili','venueRules','seating','cheering']){
  assert.equal(new URL(site.guideLinks[key]).protocol,'https:')
}
for(const name of [...bundles,'data/catalog.json','index.html']){
  const content = name === 'data/catalog.json'
    ? JSON.stringify({...catalog, site: {...site, guideLinks: {...site.guideLinks, youtube: undefined}}})
    : read('dist/'+name)
  assert(!/iOFCa8N7eZY|references\.json|source\/tracks\//.test(content))
}
console.log('校验通过',songs.length,'首',shows.length,'场',shows.reduce((n,s)=>n+s.entries.length,0),'条节目',available.length,'份谱')
