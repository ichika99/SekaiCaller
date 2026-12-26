<script setup lang="ts">
import { computed, nextTick, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { calls, format, fmtShow, L, loadPref, locale, pref, showInfo, teams, time } from '../catalog'
import { current, failed, gotoSection, playing, position, section, seek, seekRevision, song } from '../player'
import { isIntervalKind, ppphRounds, regularKinds, usesHands, vocalKinds } from '../editor/sheet-rules.mjs'
import { cueRanges, cueRuns } from '../cueRuns.mjs'
import type { Cue, Line, Sheet, Show, Track } from '../types'
import Icon from '../components/Icon.vue'
import IconButton from '../components/IconButton.vue'
import CueButton from '../components/CueButton.vue'
import '../editor/special-note.css'

const { track, sheet, origin, no } = defineProps<{ track: Track; sheet: Sheet; origin?: Show; no: number }>()
const noteOpen = ref(!matchMedia('(max-height: 525px)').matches)
const showRomaji = ref(loadPref('romaji', '0') === '1')
defineEmits<{ details: []; sections: [] }>()
const lyrics = ref<HTMLElement>(),
  nav = ref<HTMLElement>(),
  follow = ref(true)
const label = (i: number) => L.value.sections[sheet.sections[i].name] || sheet.sections[i].name
const vocal = (c: Cue) => vocalKinds.includes(c.kind)
const counted = (c: Cue) => c.kind === 'clap' || c.kind === 'ppph'
function cueName(c: Cue) {
  if (vocal(c)) return c.label
  if (c.kind === 'special' || c.kind === 'choreo') return L.value['move.' + c.label] || c.label
  const times = counted(c) && c.label.match(/ ×\d+$/)
  return calls.value[c.kind][0] + (times ? times[0] : '')
}
function highlight({ text, romaji }: Line, sing?: Cue) {
  const part = sing?.label.replace(/[!！]$/, '').replace(/ ×\d+$/, '')
  const p = part ? text.indexOf(part) : -1
  const end = p < 0 ? -1 : p + (part?.length ?? 0) * (sing?.label.includes('×') ? (sing.hits?.length ?? 1) : 1)
  // Only the original text participates in matching and underlining sing-along cues.
  const words = []
  let offset = 0
  for (const [start, stop, reading] of (showRomaji.value && romaji) || []) {
    if (offset < start) words.push({ start: offset, stop: start })
    words.push({ start, stop, reading })
    offset = stop
  }
  if (offset < text.length) words.push({ start: offset, stop: text.length })
  return words.map(({ start, stop, reading }) => {
    const edges = [start, ...[p, end].filter(n => n > start && n < stop), stop]
    const parts = edges.slice(0, -1).flatMap((n, i) =>
      text.slice(n, edges[i + 1]).split(/(Ω)/).filter(Boolean).map(value => ({ value, sung: n >= p && n < end })),
    )
    return { parts, reading }
  })
}
interface Rail {
  kind: string
  index: number
  edge: string
  title: string
}
const runs = computed(() => cueRuns(sheet.cues))
const rows = computed(() => {
  const lines = track.lines
  const rails = lines.map(() => [] as Rail[])
  const ranges = cueRanges(runs.value, lines, sheet.sections)
  const marks = runs.value.map((cue, index) => ({
    cue, index, name: cueName(cue), vocal: vocal(cue), until: ranges[index].until,
  }))
  const movements = new Map<number, (typeof marks)[number]>()
  const annotations = lines.map(() => [] as typeof marks)
  runs.value.forEach((c, index) => {
    const { first, last } = ranges[index]
    if (regularKinds.includes(c.kind)) {
      for (let i = first; i <= last; i++) movements.set(i, marks[index])
      return
    }
    annotations[first].push(marks[index])
    if (last <= first) return
    const title = format('continuous', cueName(c)) + ' · ' + time(c.at) + ' – ' + time(c.end)
    for (let i = first; i <= last; i++) {
      rails[i].push({
        kind: c.kind,
        index,
        edge: i === first ? 'start' : i === last ? 'stop' : 'mid',
        title,
      })
    }
  })
  return lines.map((l, i) => {
    const cues = annotations[i].sort((a, b) => Number(a.vocal) - Number(b.vocal))
    const movement = movements.get(i)
    return {
      at: l.at,
      sec: sheet.sections.findIndex((s) => s.at === l.at),
      rails: rails[i],
      movement,
      showMovement: movement && movement.cue.line === l.at && ranges[movement.index].showLabel,
      words: highlight(l, cues.find(m => m.cue.kind === 'sing')?.cue),
      cues,
    }
  })
})
const hand = computed(() => {
  const t = position.value
  if (playing.value || t > 0)
    return sheet.cues.find((c) => usesHands(c.kind) && t >= c.at - (isIntervalKind(c.kind) ? 0 : 0.45) && t < c.end)
})
const count = computed(() => {
  if (!hand.value || !counted(hand.value) || !hand.value.label.match(/ ×\d+$/)) return ''
  const steps = hand.value.hits ?? []
  const done = steps.filter((h) => h <= position.value).length
  if (hand.value.kind === 'ppph') return ppphRounds(done) + '/' + ppphRounds(steps.length)
  return done + '/' + steps.length
})
function behavior(instant: boolean): ScrollBehavior {
  return instant || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
}
function resumeFollow() {
  follow.value = true
  center()
}
async function toggleRomaji() {
  const box = lyrics.value
  const anchor = box && !follow.value
    ? Array.from(box.querySelectorAll<HTMLElement>('.lyric')).find(el => el.offsetTop + el.offsetHeight > box.scrollTop)
    : undefined
  const top = box && anchor ? anchor.offsetTop - box.scrollTop : 0
  showRomaji.value = !showRomaji.value
  pref('romaji', Number(showRomaji.value))
  await nextTick()
  if (box && anchor) box.scrollTop = anchor.offsetTop - top
  else center(true)
}
function center(instant = false) {
  const box = lyrics.value,
    row = box?.querySelector<HTMLElement>('.current')
  if (!follow.value || !row || !box) return
  box.scrollTo({
    top: Math.max(0, row.offsetTop - box.clientHeight * 0.34 + row.clientHeight / 2),
    behavior: behavior(instant),
  })
}
function centerNav(instant = false) {
  const box = nav.value,
    el = box?.querySelector<HTMLElement>('.selected')
  if (!box || !el) return
  if (box.scrollWidth > box.clientWidth + 3) {
    box.scrollTo({
      left: el.offsetLeft - box.clientWidth / 2 + el.offsetWidth / 2,
      behavior: behavior(instant),
    })
  } else if (
    el.offsetTop < box.scrollTop ||
    el.offsetTop + el.offsetHeight > box.scrollTop + box.clientHeight
  ) {
    box.scrollTo({ top: el.offsetTop - box.clientHeight * 0.4, behavior: behavior(instant) })
  }
}
function align() {
  center(true)
  centerNav(true)
}
function key(e: KeyboardEvent) {
  if (['PageDown', 'PageUp', 'Home', 'End', 'ArrowUp', 'ArrowDown'].includes(e.key)) follow.value = false
}
watch(() => sheet, () => center(true), { flush: 'post' })
watch(noteOpen, () => center(true), { flush: 'post' })
watch(locale, align, { flush: 'post' })
watch(current, () => center(), { flush: 'post' })
watch(section, () => centerNav(), { flush: 'post' })
watch(
  seekRevision,
  () => {
    follow.value = true
    align()
  },
  { flush: 'post' },
)
onMounted(() => {
  align()
  window.addEventListener('resize', align)
})
onBeforeUnmount(() => window.removeEventListener('resize', align))
</script>
<template>
  <section class="songView" :class="{ playing }">
    <aside class="outline">
      <div class="trackInfo">
        <div class="art"><img class="cover" :src="song.cover" alt="" /></div>
        <div class="meta">
          <h1 lang="ja">{{ song.title }}</h1>
          <div class="credit">
            {{ song.artist }} <span>·</span> {{ song.units.map((k) => teams[k]).join(' / ') }}
          </div>
          <div v-if="song.callGroups.length" class="callGroups" role="group" :aria-label="L.callGroup">
            <span v-for="k in song.callGroups" :key="k" :class="k">{{ L['group.' + k] }}</span>
          </div>
          <a
            v-if="origin"
            class="origin"
            :aria-label="fmtShow(origin) + ' ' + showInfo(origin)"
            :href="'#live/' + origin.id + '/' + no"
            ><Icon name="back" :size="14" /><span>{{
              origin.name + ' ' + (L[origin.slot] || origin.slot)
            }}</span>
            #{{ no }}</a
          >
        </div>
        <IconButton action="details" icon="info" :label="L.info" @click="$emit('details')" />
      </div>
      <div class="navtitle">
        <h2>{{ L.sectionTitle }}</h2>
        <small>{{ sheet.sections.length }}</small>
      </div>
      <div id="sections" ref="nav">
        <button
          v-for="(s, i) in sheet.sections"
          :key="i"
          :data-sec="i"
          :class="{ selected: section === i }"
          @click="gotoSection(i)"
        >
          <i></i><span>{{ label(i) }}</span
          ><time>{{ time(s.at) }}</time>
        </button>
      </div>
    </aside>
    <section class="sheet paper">
      <div class="sheetbar">
        <h2>{{ L.lyrics }}</h2>
        <button class="subhead" data-do="jumpMenu" @click="$emit('sections')">
          <span id="sectionName">{{ label(section) }}</span
          ><Icon name="down" :size="14" />
        </button>
        <div id="beat" aria-hidden="true">
          <template v-if="hand"
            ><Icon :name="hand.kind" :size="16" /> {{ hand.kind === 'special' ? cueName(hand) : calls[hand.kind][0] }}
            <b v-if="count">{{ count }}</b></template
          >
        </div>
        <button class="compactSwitch" role="switch" :aria-checked="showRomaji" aria-controls="lyrics" @click="toggleRomaji">
          {{ L.romaji }}<i></i>
        </button>
      </div>
      <aside v-if="track.specialNoteHtml" class="song-note" :aria-label="L.specialNote">
        <button :aria-expanded="noteOpen" aria-controls="song-note-body" @click="noteOpen = !noteOpen">
          <Icon name="info" :size="16" />{{ L.specialNote }}<Icon name="down" :size="14" />
        </button>
        <div v-show="noteOpen" id="song-note-body" class="note-content" tabindex="0" v-html="track.specialNoteHtml"></div>
      </aside>
      <div id="fileHint" role="status" :hidden="!failed">{{ L.missing }}</div>
      <div
        id="lyrics"
        ref="lyrics"
        tabindex="0"
        :aria-label="L.synced"
        @wheel.passive="follow = false"
        @touchmove.passive="follow = false"
        @pointerdown="lyrics && $event.offsetX >= lyrics.clientWidth && (follow = false)"
        @keydown="key"
      >
        <template v-for="(row, i) in rows" :key="i">
          <button v-if="row.sec !== -1" class="divider" :data-sec="row.sec" @click="gotoSection(row.sec)">
            <b>{{ String(row.sec + 1).padStart(2, '0') }}</b
            >{{ label(row.sec) }}<i></i>
            <span v-for="r in row.rails.filter(r => r.edge !== 'start')" :key="r.index"
              class="rail bridge" :class="r.kind" aria-hidden="true"></span>
          </button>
          <div class="lyric" :class="{ hasSpan: row.rails.length, current: current === i }">
            <span
              v-for="r in row.rails"
              :key="r.index"
              class="rail"
              :class="[r.kind, r.edge]"
              :data-span="r.index"
              role="img"
              :title="r.title"
              :aria-label="r.title"
            ></span>
            <div class="timing">
              <button tabindex="-1" :title="format('jumpTo', time(row.at))" @click="seek(row.at)">
                <time>{{ time(row.at) }}</time>
              </button>
              <template v-if="row.movement">
                <CueButton v-if="row.showMovement" v-bind="row.movement" />
                <span v-else class="continuation" :title="format('continuous', row.movement.name)">
                  <Icon :name="row.movement.cue.kind" :size="13" />
                  <span v-if="row.sec !== -1">{{ row.movement.name }}</span>
                </span>
              </template>
            </div>
            <div class="phrase">
              <button
                class="words"
                :class="{ annotated: showRomaji && track.lines[i].romaji }"
                :data-line="i"
                :title="format('jumpTo', time(row.at))"
                @click="seek(row.at)"
              >
                <span lang="ja">
                  <component v-for="(word, j) in row.words" :key="j" :is="word.reading ? 'ruby' : 'span'">
                    <span v-for="(p, k) in word.parts" :key="k" :class="{ sung: p.sung, greek: p.value === 'Ω' }">{{ p.value }}</span>
                    <rt v-if="word.reading" lang="ja-Latn" aria-hidden="true">{{ word.reading }}</rt>
                  </component>
                </span>
              </button>
              <div class="marks"><CueButton v-for="cue in row.cues" :key="cue.index" v-bind="cue" /></div>
            </div>
          </div>
        </template>
        <div class="endspace"></div>
      </div>
      <button
        id="return"
        :class="{ gone: follow }"
        data-do="follow"
        @click="resumeFollow"
      >
        <Icon name="locate" :size="17" />{{ L.follow }}
      </button>
    </section>
  </section>
</template>
