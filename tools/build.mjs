import {assetStem} from './asset-name.mjs'
import {compileTrack} from './sheets.mjs'
import {romajiFor} from './romaji.mjs'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const root = new URL('../',import.meta.url)
const file = f => new URL(f,root)
const read = f => fs.readFileSync(file(f),'utf8')
const json = f => JSON.parse(read('source/'+f+'.json'))
const sha = v => createHash('sha256').update(v).digest('hex')
// Read the movie presentation duration, including edit lists, from the M4A header.
function movieDuration(audio){
  function box(data,type){
    for(let i=0;i+8<=data.length;){
      const size=data.readUInt32BE(i)||data.length-i
      const extended=size===1
      const length=extended?Number(data.readBigUInt64BE(i+8)):size
      const header=extended?16:8
      assert(length>=header&&i+length<=data.length,'M4A 容器长度异常')
      if(data.toString('ascii',i+4,i+8)===type)return data.subarray(i+header,i+length)
      i+=length
    }
    throw Error('M4A 缺少 '+type)
  }
  const mvhd=box(box(audio,'moov'),'mvhd')
  assert([0,1].includes(mvhd[0]))
  const ticks=mvhd[0]?Number(mvhd.readBigUInt64BE(24)):mvhd.readUInt32BE(16)
  return ticks/mvhd.readUInt32BE(mvhd[0]?20:12)
}
export function compileContent({dev=false,previous,dirty=new Set()}={}){
  const {tracks,mediaBaseUrl,...site} = json('site')
  const catalog = json('catalog')
  const media = (process.env.MEDIA_BASE_URL?.trim() || mediaBaseUrl.trim()).replace(/\/+$/,'')
  if(media){
    const url=new URL(media)
    assert(url.protocol==='https:'&&!url.username&&!url.password&&!url.search&&!url.hash,'使用不含凭证、参数和片段的 HTTPS 媒体根地址')
  }
  const bundleAudio=!media
  const dictionaries = Object.fromEntries(site.locales.map(lang=>[lang,json('locales/'+lang)]))
  assert(dictionaries[site.defaultLocale])
  assert(tracks.some(t=>t.id===site.defaultTrack)&&new Set(tracks.map(t=>t.id)).size===tracks.length)

  assert(Object.values(site.pageSize).every(n=>Number.isInteger(n)&&n>0))
  assert(site.locales.every(k=>/^[a-zA-Z0-9-]+$/.test(k)))

  // A game ID identifies the song across the catalog, setlists and practice files.
  const stems=new Map()
  for(const song of catalog.songs){
    const {id,gameId,cover}=song
    assert(Number.isSafeInteger(gameId)&&gameId>0,id+' 游戏 ID 无效')
    assert.equal(id,'pjsk-'+gameId,'曲目 ID 应由游戏 ID 生成')
    const stem=assetStem(song)
    assert.equal(cover,'assets/covers/'+stem+'.webp',id+' 封面名称不匹配')
    assert(!stems.has(id),id+' 曲目重复')
    stems.set(id,stem)
  }
  for(const [oldId,id] of Object.entries(site.legacySongIds||{})){
    assert(stems.has(id)&&!stems.has(oldId)&&!catalog.shows.some(s=>s.id===oldId),oldId+' 旧链接映射无效')
  }
  const calls=dictionaries[site.defaultLocale].calls
  const callsKey=JSON.stringify(calls)
  const data=new Map()
  const assets=new Set(['assets/mark.svg','assets/sfx/hai.wav','assets/sfx/wu.wav'])
  for(const song of catalog.songs)assets.add(song.cover)
  for(const {poster} of catalog.shows){
    assert(/^assets\/shows\/[a-z0-9-]+\.webp$/.test(poster),'演出封面路径无效 '+poster)
    assets.add(poster)
  }
  for(const t of tracks){
    const stem=stems.get(t.id)
    assert(stem,'曲库缺少 '+t.id)
    assert.equal(t.file,stem+'.m4a',t.id+' 全曲名称不匹配')
    assert(/^[a-f0-9]{64}$/.test(t.sha256)&&t.bytes>0&&Number.isFinite(t.duration)&&t.duration>0)
    const path=file('assets/'+t.file)
    if(dev){
      if(bundleAudio)assert.equal(fs.statSync(path).size,t.bytes,t.id+' 音频大小有误')
    }else if(fs.existsSync(path)){
      const audio=fs.readFileSync(path)
      assert.equal(audio.length,t.bytes,t.id+' 音频大小有误')
      assert.equal(sha(audio),t.sha256,t.id+' 音频校验失败')
      assert.equal(Math.round(movieDuration(audio)*1000)/1000,t.duration,t.id+' 音轨时长不符')
    }else if(bundleAudio)throw Error('缺少发布所需的全曲 assets/'+t.file)
    const source=bundleAudio?'assets/'+t.file:media+'/'+t.file
    if(bundleAudio)assets.add(source)
    const cached=dev && previous?.callsKey===callsKey && !dirty.has(stem) && previous.data.get(t.id)
    const sheet=cached && cached.duration===t.duration && cached.source===source
      ? cached : {...compileTrack(t,stem,calls),source}
    if(sheet!==cached)for(const line of sheet.lines){
      const romaji=romajiFor(line.text)
      if(romaji.length)line.romaji=romaji
    }
    data.set(t.id,sheet)
  }
  const groups=Object.keys(site.callGroups)
  for(const song of catalog.songs){
    const track=data.get(song.id)
    const cues=track?.reviewed?.cues ?? track?.draft.cues ?? []
    const kinds=new Set(cues.map(c=>c.kind))
    song.callGroups=groups.filter(key=>site.callGroups[key].some(kind=>kinds.has(kind)))
  }
  data.set('catalog',{...catalog,site,dictionaries,available:tracks.map(t=>t.id),hitTimeline:json('hit-timeline'),cueSfx:json('cue-sfx')})
  return {data,assets,callsKey}
}

export function buildContent(){
  const {data,assets}=compileContent()
  const out=file('.generated/')
  if(fs.existsSync(out)){
    assert(!fs.lstatSync(file('.generated')).isSymbolicLink()&&fs.existsSync(new URL('data/catalog.json',out)), '未知的 .generated 目录')
    fs.rmSync(out,{recursive:true})
  }
  fs.mkdirSync(new URL('data/',out),{recursive:true})
  for(const [name,value] of data)fs.writeFileSync(new URL('data/'+name+'.json',out),JSON.stringify(value))
  for(const dir of ['covers','sfx','shows'])fs.mkdirSync(new URL('assets/'+dir+'/',out),{recursive:true})
  for(const asset of assets)fs.copyFileSync(file(asset),new URL(asset,out))
  const {available,site}=data.get('catalog')
  console.log('已生成',available.length,'份谱，'+site.locales.join(' / '))
}
