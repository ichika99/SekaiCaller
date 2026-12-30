import {assetStem} from './asset-name.mjs'
import {playbackSource, validateTrack, verifyRecording} from './recordings.mjs'
import {compileTrack} from './sheets.mjs'
import {romajiFor} from './romaji.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const root = new URL('../',import.meta.url)
const file = f => new URL(f,root)
const read = f => fs.readFileSync(file(f),'utf8')
const json = f => JSON.parse(read('source/'+f+'.json'))
export function compileContent({dev=false,previous,dirty=new Set()}={}){
  const {tracks,...site} = json('site')
  const catalog = json('catalog')
  const dictionaries = Object.fromEntries(site.locales.map(lang=>[lang,json('locales/'+lang)]))
  assert(dictionaries[site.defaultLocale])
  assert(tracks.some(t=>t.id===site.defaultTrack)&&new Set(tracks.map(t=>t.id)).size===tracks.length)

  assert(Object.values(site.pageSize).every(n=>Number.isInteger(n)&&n>0))
  assert(site.locales.every(k=>/^[a-zA-Z0-9-]+$/.test(k)))

  // A game ID identifies the song across the catalog, setlists and practice files.
  const songsById=new Map()
  for(const song of catalog.songs){
    const {id,gameId,cover}=song
    assert(Number.isSafeInteger(gameId)&&gameId>0,id+' 游戏 ID 无效')
    assert.equal(id,'pjsk-'+gameId,'曲目 ID 应由游戏 ID 生成')
    const stem=assetStem(song)
    assert.equal(cover,'assets/covers/'+stem+'.webp',id+' 封面名称不匹配')
    assert(!songsById.has(id),id+' 曲目重复')
    songsById.set(id,song)
  }
  for(const [oldId,id] of Object.entries(site.legacySongIds||{})){
    assert(songsById.has(id)&&!songsById.has(oldId)&&!catalog.shows.some(s=>s.id===oldId),oldId+' 旧链接映射无效')
  }
  const calls=dictionaries[site.defaultLocale].calls
  const callsKey=JSON.stringify(calls)
  const data=new Map()
  const assets=new Set(['assets/mark.svg','assets/sfx/hai.wav','assets/sfx/wu.wav'])
  const {units,featured,shows}=site.home
  assert(units.length && new Set(units).size===units.length,'首页团队不能为空或重复')
  assert(new Set(featured).size===featured.length && featured.every(id=>songsById.has(id)),'首页推荐曲目重复或不在曲库')
  assert(new Set(shows).size===shows.length && shows.every(id=>catalog.shows.some(s=>s.id===id)),'首页演唱会重复或场次不存在')
  for(const unit of units){
    assert(/^[a-z0-9]+$/.test(unit) && Object.hasOwn(site.teams,unit),'首页团队无效 '+unit)
    for(const lang of site.locales) assert(dictionaries[lang].portrait[unit],lang+' 缺少首页角色名称 '+unit)
    assets.add(`assets/stage/${unit}.webp`)
    assets.add(`assets/stage/${unit}-logo.webp`)
  }
  for(const song of catalog.songs)assets.add(song.cover)
  for(const {poster} of catalog.shows){
    assert(/^assets\/shows\/[a-z0-9-]+\.webp$/.test(poster),'演出封面路径无效 '+poster)
    assets.add(poster)
  }
  for(const t of tracks){
    const song=songsById.get(t.id)
    validateTrack(t,song)
    const stem=assetStem(song)
    const source=playbackSource(t)
    const path=file('assets/'+t.file)
    const audio=fs.lstatSync(path,{throwIfNoEntry:false})
    if(audio){
      assert(audio.isFile()&&audio.size===t.bytes,t.id+' 本地音频类型或大小有误')
      if(!dev)verifyRecording(t,fs.readFileSync(path))
    }
    const cached=dev && previous?.callsKey===callsKey && !dirty.has(stem) && previous.data.get(t.id)
    const sheet=cached && cached.duration===t.duration && cached.source===source
      ? cached : {...compileTrack(t,stem,calls),source}
    if(sheet!==cached){
      for(const line of sheet.lines){
        const romaji=romajiFor(line.text)
        if(romaji.length)line.romaji=romaji
      }
      for(const part of [sheet.draft,sheet.reviewed].filter(Boolean)){
        for(const cue of part.cues){
          if(cue.kind!=='reply'&&cue.kind!=='sing')continue
          const romaji=romajiFor(cue.label)
          if(romaji.length)cue.romaji=romaji
        }
      }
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
  return {data,assets,callsKey,tracks}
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
  for(const dir of ['covers','sfx','shows','stage'])fs.mkdirSync(new URL('assets/'+dir+'/',out),{recursive:true})
  for(const asset of assets)fs.copyFileSync(file(asset),new URL(asset,out))
  const {available,site}=data.get('catalog')
  console.log('已生成',available.length,'份谱，'+site.locales.join(' / '))
}
