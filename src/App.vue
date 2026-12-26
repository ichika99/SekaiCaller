<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watchEffect } from 'vue'
import {
  L,
  site,
  available,
  songsById,
  shows,
  fmtShow,
  showInfo,
  songPath,
  readyFor,
  dictionaries,
  locale,
  setLocale,
  pref,
  loadPref,
  time,
} from './catalog'
import {
  activate,
  audio,
  dragging,
  fullPlayer,
  gotoSection,
  keepPlaying,
  loadTrack,
  section,
  seek,
  sheet,
  song,
  toggle,
  toast,
  track,
} from './player'
import type { Show, Song } from './types'
import Icon from './components/Icon.vue'
import IconButton from './components/IconButton.vue'
import Wordmark from './components/Wordmark.vue'
import Units from './components/Units.vue'
import AudioPlayer from './components/AudioPlayer.vue'
import SfxPanel from './components/SfxPanel.vue'
import HomeView from './views/HomeView.vue'
import CatalogView from './views/CatalogView.vue'
import LiveView from './views/LiveView.vue'
import GuideView from './views/GuideView.vue'
import CallbookView from './views/CallbookView.vue'

const dark = ref(loadPref('dark', '0') === '1')
watchEffect(() => document.documentElement.classList.toggle('dark', dark.value))
function theme() {
  dark.value = !dark.value
  pref('dark', Number(dark.value))
}
const nav = { catalog: 'sing', live: 'live', song: 'book', guide: 'guide' }
const menu = ref(false)
const menuButton = ref<HTMLButtonElement>()
const firstVisit = !location.hash || location.hash === '#home'
const narrowScreen = window.matchMedia('(max-width: 760px)')
function resetMenu() {
  menu.value = false
}
async function toggleMenu(event: MouseEvent) {
  menu.value = !menu.value
  if (menu.value && event.detail === 0) {
    await nextTick()
    document.querySelector<HTMLAnchorElement>('#sectionsNav a')?.focus()
  }
}
function closeMenu() {
  if (menu.value) menuButton.value?.focus()
  menu.value = false
}
function returnHome() {
  menu.value = false
  if (route.value === 'home') window.scrollTo(0, 0)
}
const route = ref(''),
  songTitle = ref(''),
  show = shallowRef<Show>(),
  no = ref(0),
  loadError = ref(false)
const modal = ref<HTMLDialogElement>()
const kind = ref(''),
  detail = shallowRef(song.value)
const title = computed(() => (kind.value === 'details' ? detail.value.title : L.value[kind.value]))
watchEffect(() => {
  document.documentElement.lang = locale.value
  if (route.value) document.title = (songTitle.value || L.value[route.value]) + ' · ' + site.name
})
function chooseSection(i: number) {
  modal.value?.close()
  gotoSection(i)
}
function popup(name: string, s?: Song) {
  if (s) detail.value = s
  kind.value = name
  nextTick(() => modal.value?.showModal())
}
function select(s: Song, origin = '') {
  if (readyFor(s)) location.hash = songPath(s, origin)
  else popup('details', s)
}

let revision = 0,
  catalogY = 0,
  showsY = 0
async function navigate() {
  const token = ++revision
  menu.value = false
  modal.value?.close()
  kind.value = ''
  if (route.value === 'catalog') catalogY = scrollY
  if (route.value === 'live' && !show.value) showsY = scrollY
  if (!keepPlaying.value) audio.pause()
  dragging.value = fullPlayer.value = loadError.value = false
  const bits = location.hash.slice(1).split('/')
  let page = !bits[0] || bits[0] === 'home' ? 'home' : Object.hasOwn(nav, bits[0]) ? bits[0] : 'catalog'
  let withdrawn: Song | undefined
  if (page === 'song' && bits[1]) {
    if (site.legacySongIds && Object.hasOwn(site.legacySongIds, bits[1])) {
      bits[1] = site.legacySongIds[bits[1]]
      history.replaceState(null, '', '#' + bits.join('/'))
    }
    if (!available.includes(bits[1]) && !shows.some((s) => s.id === bits[1])) {
      withdrawn = songsById.get(bits[1])
      page = 'catalog'
      history.replaceState(null, '', '#catalog')
    }
  }
  const id = page === 'song' && available.includes(bits[1]) ? bits.splice(1, 1)[0] : site.defaultTrack
  const selected = songsById.get(id)!
  show.value = shows.find((s) => s.id === bits[1])
  no.value = Number(bits[2]) || 0
  songTitle.value = page === 'song' ? selected.title : ''
  document.body.dataset.page = route.value = page
  await nextTick()
  if (token !== revision) return
  window.scrollTo(0, page === 'catalog' ? catalogY : page === 'live' && !show.value ? showsY : 0)
  if (withdrawn) popup('details', withdrawn)
  if (page === 'live' && no.value)
    document.querySelector('.programRow.focused')?.scrollIntoView({ block: 'center' })
  if (page !== 'song') return
  try {
    const data = await loadTrack(id)
    if (token !== revision) return
    activate(selected, data)
    fullPlayer.value = true
  } catch {
    if (token === revision) loadError.value = true
  }
}
function shortcut(e: KeyboardEvent) {
  if (menu.value) {
    if (e.key === 'Escape') closeMenu()
    return
  }
  if (!fullPlayer.value || modal.value?.open || e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return
  if (e.target instanceof Element && e.target.closest('select,input,button,a')) return
  if (e.key === ' ') {
    e.preventDefault()
    toggle()
  }
  if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
    e.preventDefault()
    seek(audio.currentTime + (e.key === 'ArrowLeft' ? -5 : 5))
  }
}
onMounted(() => {
  narrowScreen.addEventListener('change', resetMenu)
  history.scrollRestoration = 'manual'
  window.addEventListener('hashchange', navigate)
  document.addEventListener('keydown', shortcut)
  navigate()
})
onBeforeUnmount(() => {
  narrowScreen.removeEventListener('change', resetMenu)
  window.removeEventListener('hashchange', navigate)
  document.removeEventListener('keydown', shortcut)
})
</script>
<template>
  <header id="header">
    <div class="bar">
      <a class="logo" href="#home" :aria-label="site.name + ' · ' + L.home" @click="returnHome">
        <Wordmark :aria-label="site.name" />
      </a>
      <nav id="sectionsNav" :aria-label="L.menu" :class="{ expanded: menu }" @click="menu = false">
        <a
          v-for="(icon, key) in nav"
          :key="key"
          :href="key === 'song' ? songPath(song) : '#' + key"
          :aria-current="route === key ? 'page' : undefined"
          ><Icon :name="icon" :size="18" />{{ L[key] }}</a
        >
      </nav>
      <div class="tools">
        <label class="language" :title="L.locale">
          <Icon name="globe" /><span>{{ L.shortLanguage }}</span><Icon name="down" :size="13" />
          <select
            id="locale"
            :value="locale"
            :aria-label="L.locale"
            @change="setLocale(($event.target as HTMLSelectElement).value)"
          >
            <option v-for="v in site.locales" :key="v" :value="v" :lang="v">{{ dictionaries[v].language }}</option>
          </select>
        </label>
        <IconButton
          action="mode"
          :icon="dark ? 'sun' : 'moon'"
          :label="dark ? L.light : L.dark"
          @click="theme"
        />
        <button
          ref="menuButton" class="compactNav" aria-controls="sectionsNav"
          :aria-label="menu ? L.close : L.menu" :aria-expanded="menu" @click="toggleMenu"
        ><Icon :name="menu ? 'x' : 'menu'" :size="23" /></button>
      </div>
    </div>
  </header>
  <button v-if="menu" class="scrim" :aria-label="L.close" tabindex="-1" @click="closeMenu" />
  <main id="app">
    <KeepAlive include="HomeView,CatalogView,LiveView">
      <HomeView v-if="route === 'home'" :first-visit="firstVisit" />
      <CatalogView v-else-if="route === 'catalog'" @select="select" @details="popup('details', $event)" />
      <LiveView v-else-if="route === 'live'" :show="show" :no="no" @select="select" />
      <GuideView v-else-if="route === 'guide'" />
      <CallbookView
        v-else-if="fullPlayer && sheet && track"
        :key="song.id"
        :track="track"
        :sheet="sheet"
        :origin="show"
        :no="no"
        @details="popup('details', song)"
        @sections="popup('jumpMenu')"
      />
    </KeepAlive>
    <div v-if="loadError" class="empty">
      {{ L.loadError }} <button data-do="retry" @click="navigate">{{ L.retry }}</button>
    </div>
  </main>
  <AudioPlayer @sfx="popup('sfx')" />
  <dialog id="modal" ref="modal" @click.self="modal?.close()">
    <div class="modalhead">
      <h2>{{ title }}</h2>
      <IconButton action="close" icon="x" :label="L.close" @click="modal?.close()" />
    </div>
    <div class="modalbody">
      <template v-if="kind === 'details'">
        <div class="details">
          <img class="cover" :src="detail.cover" alt="" />
          <div>
            <Units :units="detail.units" />
            <p>{{ detail.artist }}</p>
            <a
              v-if="readyFor(detail)"
              class="ready"
              data-do="close"
              :href="songPath(detail)"
              @click="modal?.close()"
              >{{ L.start }}</a
            >
            <span v-else class="pending">{{ L.notReady }}</span>
          </div>
        </div>
        <p v-if="detail.aliases.length" class="aliases">{{ detail.aliases.join(' · ') }}</p>
        <h3>{{ L.appearances }}</h3>
        <a
          v-for="{ show: live, e } in detail.appearances"
          :key="live.id + '/' + e.no"
          class="appearance"
          :href="'#live/' + live.id + '/' + e.no"
          data-do="close"
          @click="modal?.close()"
        >
          <span
            >{{ fmtShow(live) }}<small>{{ showInfo(live) }}</small></span
          ><b>#{{ String(e.no).padStart(2, '0') }}</b
          ><Icon name="next" :size="16" />
        </a>
      </template>
      <div v-else-if="kind === 'jumpMenu'" class="jumpMenu">
        <button
          v-for="(s, i) in sheet?.sections"
          :key="i"
          :data-sec="i"
          :class="{ selected: section === i }"
          @click="chooseSection(i)"
        >
          {{ L.sections[s.name] || s.name }} <time>{{ time(s.at) }}</time>
        </button>
      </div>
      <SfxPanel v-else-if="kind === 'sfx'" />
    </div>
  </dialog>
  <div id="toast" role="status" :class="{ visible: toast }">{{ L[toast] }}</div>
</template>
