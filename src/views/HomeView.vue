<script setup lang="ts">
import { computed, nextTick, onDeactivated, onMounted, ref } from 'vue'
import {
  L, cardTitle, fmtShow, locale, readyFor, seriesName, showInfo, shows, site,
  songPath, songs, songsById, teams,
} from '../catalog'
import Icon from '../components/Icon.vue'
import HomeHeadline from '../components/HomeHeadline.vue'
import Wordmark from '../components/Wordmark.vue'
import '../home.css'

const props = defineProps<{ firstVisit: boolean }>()
const { units, featured } = site.home
const split = Math.ceil(units.length / 2)
const ribbonSets = [units.slice(0, split), units.slice(split)]
const concerts = site.home.shows.map(id => shows.find(s => s.id === id)!)
const active = ref(units[0])
const selected = ref(active.value)
const visited = ref(new Set([active.value]))
const cast = ref<HTMLElement>()
const offset = ref(0)
const intro = ref<HTMLDialogElement>()
const stage = ref<HTMLElement>()
const pageSize = 4

// The opening selection mixes units. Every link goes through the normal practice checks.
const pool = computed(() => {
  if (active.value === 'vs') {
    return featured.flatMap(id => {
      const song = songsById.get(id)
      return song && readyFor(song) ? [song] : []
    })
  }
  return songs.filter(song => song.units[0] === active.value && readyFor(song))
})
const picks = computed(() => {
  const list = pool.value
  return Array.from({ length: Math.min(pageSize, list.length) }, (_, i) => list[(offset.value + i) % list.length])
})
async function choose(unit: string) {
  selected.value = unit
  if (unit === active.value) return

  // Decode the actual image in its own hidden layer, without moving the current one.
  visited.value.add(unit)
  await nextTick()
  const next = cast.value?.querySelector<HTMLImageElement>(`[data-unit="${unit}"] img`)
  if (!next) return
  try {
    await next.decode()
  } catch {
    visited.value.delete(unit)
    if (selected.value === unit) selected.value = active.value
    return
  }
  // During rapid clicks let one portrait fade in, then go straight to the latest choice.
  const current = cast.value?.querySelector('.portrait[aria-hidden=false]')
  const fade = current?.getAnimations().find(a => 'transitionProperty' in a && a.transitionProperty === 'opacity')
  if (fade) await Promise.allSettled([fade.finished])
  if (selected.value !== unit || active.value === unit) return
  active.value = unit
  offset.value = 0
}
function shuffle() {
  offset.value = (offset.value + pageSize) % pool.value.length
}
function skipIntro() {
  const dialog = intro.value
  if (!dialog) return
  // Seek every layer to the same point in the opening, preserving the stagger.
  const exit = dialog.querySelector('.ribbons')?.getAnimations()[0]
  if (!exit) return dialog.close()
  const start = exit.effect?.getTiming().delay ?? 0
  for (const motion of [...dialog.getAnimations({ subtree: true }), ...(stage.value?.getAnimations() ?? [])]) {
    motion.currentTime = Math.max(Number(motion.currentTime), start)
    motion.playbackRate = 3
  }
}
onMounted(() => {
  if (props.firstVisit && !matchMedia('(prefers-reduced-motion: reduce)').matches) intro.value?.showModal()
})
onDeactivated(() => {
  intro.value?.close()
})
</script>

<template>
  <div id="landing" :data-unit="active">
    <section class="hero" :aria-label="L.homeLabel">
      <div class="layer"></div><div class="band"></div><div class="beam"></div>
      <div class="wide" ref="stage">
        <div class="disc"><i></i><b></b></div><div class="streak"></div>
        <div class="starfield" aria-hidden="true"></div>
        <div id="cast" ref="cast">
          <div
            v-for="unit in visited" :key="unit" class="portrait" :data-unit="unit"
            :aria-hidden="unit !== active"
          >
            <img class="singer" :src="`assets/stage/${unit}.webp`" :alt="L.portrait[unit]" fetchpriority="high" />
          </div>
        </div>
        <svg class="orbit" viewBox="0 0 1500 560" preserveAspectRatio="none" aria-hidden="true" fill="none" stroke="white">
          <path d="M530 540Q720 524 1150 407C1390 343 1630 197 1486 182" stroke-width="2.4" opacity=".9" />
          <path d="M570 558Q777 527 1208 403C1360 360 1610 229 1505 194" stroke-width="1.2" opacity=".85" />
          <path d="M681 539Q993 492 1263 370T1483 180C1535 219 1432 301 1268 374T681 539Z" fill="white" opacity=".6" />
        </svg>
        <div class="stageCopy">
          <div id="fan">{{ L.homeLabel }}</div>
          <h1 lang="ja">
            <HomeHeadline :aria-label="L.homeTitle" />
          </h1>
          <div class="cta">
            <a class="btn primary" href="#catalog">
              <span class="go"><Icon name="play" :size="15" /></span>{{ L.chooseSong }}<Icon name="arrow" :size="22" />
            </a>
            <a class="btn secondary" href="#guide"><Icon name="cheer" />{{ L.introGuide }}</a>
          </div>
        </div>
        <div class="faces" role="group" :aria-label="L.switchStage">
          <button
            v-for="unit in units" :key="unit" class="unitKey" :class="unit" :data-unit="unit"
            :aria-pressed="unit === selected" :title="teams[unit] + ' · ' + L.portrait[unit]" @click="choose(unit)"
          >
            <img :src="`assets/stage/${unit}-logo.webp`" :alt="teams[unit]" />
          </button>
        </div>
        <div class="frontStars" aria-hidden="true"></div>
      </div>
      <svg class="shore" preserveAspectRatio="none" viewBox="0 0 1440 112" aria-hidden="true">
        <path fill="white" opacity=".38" d="M0 18Q490 128 1440 0V112H0Z" />
        <path fill="#03d9c3" d="M0 49Q779 130 1440 6V112H0Z" />
        <path fill="#ffde40" d="M1130 62 1440 11V36Z" />
        <path fill="var(--bg)" d="M0 37Q632 140 1440 24V112H0Z" />
      </svg>
    </section>
    <section v-if="picks.length" class="picks wrap" :aria-label="L.featured">
      <div class="pickTop">
        <h2 class="lab"><i class="motif"></i>{{ L.featured }}<small v-if="locale === 'zh-CN'">{{ L.featuredTag }}</small></h2>
        <button v-if="pool.length > pageSize" class="more" @click="shuffle"><Icon name="shuffle" :size="17" />{{ L.shuffle }}</button>
      </div>
      <div class="songTiles" aria-live="polite">
        <a v-for="s in picks" :key="s.id" class="pickCard track" :class="s.units[0]" :href="songPath(s)" :title="s.title + ' · ' + s.artist">
          <img :src="s.cover" alt="" />
          <span class="trackText">
            <span class="teamName">{{ teams[s.units[0]] }}</span>
            <strong lang="ja">{{ s.title }}</strong><small>{{ s.artist }}</small>
          </span>
          <span class="arrowTiny"><Icon name="next" :size="13" /></span>
        </a>
      </div>
    </section>
    <section v-if="concerts.length" class="picks wrap" :aria-label="L.live">
      <div class="pickTop">
        <h2 class="lab"><i class="motif"></i>{{ L.live }}<small v-if="locale === 'zh-CN'">{{ L.liveTag }}</small></h2>
        <a class="more" href="#live">{{ L.shows }}<Icon name="arrow" :size="18" /></a>
      </div>
      <div class="songTiles">
        <a
          v-for="s in concerts" :key="s.id" class="pickCard showPick" :href="'#live/' + s.id"
          :title="fmtShow(s) + ' · ' + showInfo(s)"
        >
          <span class="billboard" :style="{ '--backdrop': `url('${s.poster}')` }">
            <img class="poster" :src="s.poster" alt="" loading="lazy" />
          </span>
          <span class="trackText">
            <span class="teamName"><Icon name="live" :size="14" />{{ seriesName(s.series) }}</span>
            <strong>{{ cardTitle(s) }}</strong>
            <small><time :datetime="s.date">{{ s.date }}</time> · {{ L[s.city] }} {{ L[s.slot] }}</small>
          </span>
          <span class="arrowTiny"><Icon name="next" :size="13" /></span>
        </a>
      </div>
    </section>
    <dialog id="splash" ref="intro" :aria-label="site.name" @cancel.prevent="skipIntro">
      <div
        v-for="(ribbons, side) in ribbonSets" :key="side" class="splashPanel" :class="{ lower: side === 1 }"
        aria-hidden="true" @animationend.self="side === 1 && $event.animationName === 'partStage' && intro?.close()"
      >
        <div class="ribbons">
          <i
            v-for="(unit, i) in ribbons" :key="unit" :class="unit"
            :style="{ '--i': i }"
          ></i>
        </div>
      </div>
      <div class="pulse" aria-hidden="true"></div>
      <div class="splashInner">
        <Wordmark :aria-label="site.name" />
        <div class="beats" aria-hidden="true">
          <i v-for="(unit, i) in units" :key="unit" :class="unit" :style="{ '--i': i }"></i>
        </div>
      </div>
    </dialog>
  </div>
</template>
