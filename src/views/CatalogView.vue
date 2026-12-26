<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  L,
  format,
  site,
  teams,
  songs,
  shows,
  fmtEdition,
  fmtShow,
  seriesId,
  readyFor,
  searchable,
  loadPref,
  pref,
} from '../catalog'
import type { Song, ViewMode } from '../types'
import Icon from '../components/Icon.vue'
import Units from '../components/Units.vue'
import Readiness from '../components/Readiness.vue'
import SearchBox from '../components/SearchBox.vue'

defineEmits<{ select: [song: Song]; details: [song: Song] }>()
const headings = ['title', 'unit', 'artist', 'live', 'ready'] as const
type SortKey = (typeof headings)[number] | 'default'
const editions = new Map(shows.map((s) => [seriesId(s), s]))
const units = Object.keys(site.teams).filter((u) => songs.some((s) => s.units.includes(u)))
const q = ref(''),
  unit = ref(''),
  live = ref(''),
  callGroup = ref(''),
  ready = ref(false)
const view = ref<ViewMode>(loadPref('view', 'grid') === 'grid' ? 'grid' : 'list')
const page = ref(1),
  sort = ref<SortKey>('default'),
  asc = ref(true)
const size = computed(() => site.pageSize[view.value])
const matches = computed(() => {
  const list = songs
    .map((s) => ({ s, r: searchable(s, q.value) }))
    .filter(
      ({ s, r }) =>
        r < 99 &&
        (!unit.value || s.units.includes(unit.value)) &&
        (!live.value || s.editions.some((a) => seriesId(a.show) === live.value)) &&
        (!callGroup.value || s.callGroups.includes(callGroup.value)) &&
        (!ready.value || readyFor(s)),
    )
  const k = sort.value
  function compare(a: Song, b: Song) {
    if (k === 'live') return a.editions.length - b.editions.length
    if (k === 'ready') return Number(readyFor(a)) - Number(readyFor(b))
    if (k === 'unit') return a.units.join().localeCompare(b.units.join())
    if (k === 'default')
      return Number(readyFor(b)) - Number(readyFor(a)) || b.editions.length - a.editions.length
    return a[k].localeCompare(b[k], 'ja')
  }
  return list
    .sort(
      (a, b) =>
        (k === 'default' ? a.r - b.r : 0) ||
        compare(a.s, b.s) * (asc.value ? 1 : -1) ||
        a.s.title.localeCompare(b.s.title, 'ja'),
    )
    .map((x) => x.s)
})
const pages = computed(() => Math.max(1, Math.ceil(matches.value.length / size.value)))
const slice = computed(() => matches.value.slice((page.value - 1) * size.value, page.value * size.value))
const label = (k: SortKey) =>
  k === 'default' ? L.value.standard : k === 'ready' ? L.value.song : k === 'live' ? L.value.edition : L.value[k]
const links = (s: Song) => {
  const first = s.editions.find((a) => seriesId(a.show) === live.value)
  return (first ? [first, ...s.editions.filter((a) => a !== first)] : s.editions).slice(0, 2)
}
watch([q, unit, live, callGroup, ready], () => (page.value = 1))
function setView(next: ViewMode) {
  const first = (page.value - 1) * size.value
  view.value = next
  page.value = 1 + Math.floor(first / size.value)
  pref('view', next)
}
function sortBy(k: SortKey) {
  asc.value = sort.value === k ? !asc.value : !['live', 'ready'].includes(k)
  sort.value = k
  page.value = 1
}
function go(n: number) {
  page.value = n
  window.scrollTo(0, 0)
}
function reset() {
  q.value = unit.value = live.value = callGroup.value = ''
  ready.value = false
  sort.value = 'default'
  asc.value = true
  go(1)
}
</script>
<template>
  <section class="listing">
    <div class="list-title">
      <h1>{{ L.catalog }}</h1>
      <span id="count">{{ format('count', matches.length) }}</span>
      <div id="gridSort" :hidden="view !== 'grid'">
        <select
          :aria-label="L.sort"
          :value="sort"
          @change="sortBy(($event.target as HTMLSelectElement).value as SortKey)"
        >
          <option value="default">{{ L.standard }}</option>
          <option v-for="k in headings" :key="k" :value="k">{{ label(k) }}</option>
        </select>
        <button
          class="icon"
          data-do="reverse"
          :title="L.direction"
          :aria-label="L.direction"
          :disabled="sort === 'default'"
          @click="sortBy(sort)"
        >
          <Icon :name="asc ? 'up' : 'down'" :size="16" />
        </button>
      </div>
      <div class="viewPicker">
        <button
          v-for="k in ['list', 'grid'] as const"
          :key="k"
          class="icon"
          data-do="view"
          :data-view="k"
          :title="L[k]"
          :aria-label="L[k]"
          :aria-pressed="view === k"
          @click="setView(k)"
        >
          <Icon :name="k === 'list' ? 'catalog' : 'grid'" />
        </button>
      </div>
    </div>
    <div class="filters">
      <SearchBox id="q" v-model="q" :label="L.query" />
      <div class="filterSelects">
        <select id="live" v-model="live" :aria-label="L.edition">
          <option value="">{{ L.allShows }}</option>
          <option v-for="[k, show] in editions" :key="k" :value="k">{{ fmtEdition(show) }}</option>
        </select>
        <select id="callGroup" v-model="callGroup" :aria-label="L.callGroup">
          <option value="">{{ L.allCallGroups }}</option>
          <option v-for="k in Object.keys(site.callGroups)" :key="k" :value="k">{{ L['group.' + k] }}</option>
        </select>
      </div>
      <label class="check"><input type="checkbox" id="ready" v-model="ready" />{{ L.ready }}</label
      ><button data-do="reset" class="link" @click="reset">{{ L.reset }}</button>
    </div>
    <div class="teamStrip" role="group" :aria-label="L.unit">
      <button
        v-for="k in ['', ...units]" :key="k" :class="k || 'all'" :data-unit="k"
        :title="k ? teams[k] : L.allUnits" :aria-pressed="unit === k" @click="unit = k"
      >
        <img v-if="site.home.units.includes(k)" :src="`assets/stage/${k}-logo.webp`" :alt="teams[k]" />
        <span v-else>{{ k ? teams[k] : L.allUnits }}</span>
      </button>
    </div>
    <div id="results" :class="view === 'grid' ? 'tiles' : 'paper'">
      <div v-if="view === 'grid'" class="albumGrid">
        <button
          v-for="s in slice"
          :key="s.id"
          class="tile"
          :class="s.units[0]"
          :data-title="s.id"
          :title="s.title"
          @click="$emit('select', s)"
        >
          <span class="jacket">
            <img class="cover" :src="s.cover" alt="" loading="lazy" />
            <span v-if="readyFor(s)" class="badge"><Icon name="play" :size="11" />{{ L.practice }}</span>
            <span v-else class="badge incomplete">{{ L.pending }}</span>
          </span>
          <strong lang="ja">{{ s.title }}</strong>
          <span class="byline">
            <span class="albumArtist">{{ s.artist }}</span>
            <span class="albumUnits"><Units :units="s.units" /></span>
          </span>
        </button>
      </div>
      <table v-else>
        <thead>
          <tr>
            <th
              v-for="k in headings"
              :key="k"
              :class="'c-' + k"
              :aria-sort="sort === k ? (asc ? 'ascending' : 'descending') : 'none'"
            >
              <button :data-sort="k" @click="sortBy(k)">
                {{ label(k) }}<Icon :name="sort === k ? (asc ? 'up' : 'down') : 'sort'" :size="13" />
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="s in slice" :key="s.id">
            <td class="c-title">
              <button class="track-title" :data-title="s.id" @click="$emit('select', s)">
                <img class="cover" :src="s.cover" alt="" loading="lazy" /><span lang="ja">{{ s.title }}<small class="mobileArtist">{{ s.artist }}</small></span>
              </button>
            </td>
            <td class="c-unit"><Units :units="s.units" /></td>
            <td class="c-artist">{{ s.artist }}</td>
            <td class="c-live">
              <template v-for="{ show, e } in links(s)" :key="show.id"
                ><a :title="fmtShow(show)" :href="'#live/' + show.id + '/' + e.no">{{ fmtEdition(show) }}</a
                >{{ ' ' }}</template
              ><button
                v-if="s.editions.length > 2"
                class="link"
                :data-appearances="s.id"
                :aria-label="L.appearances"
                @click="$emit('details', s)"
              >
                +{{ s.editions.length - 2 }}
              </button>
            </td>
            <td class="c-ready"><Readiness :song="s" /></td>
          </tr>
        </tbody>
      </table>
      <div v-if="!matches.length" class="empty">
        {{ L.empty }}　<button data-do="reset" @click="reset">{{ L.clear }}</button>
      </div>
      <div v-else-if="pages > 1" class="pager">
        <button
          class="icon"
          data-do="prevPage"
          :title="L.prevPage"
          :aria-label="L.prevPage"
          :disabled="page === 1"
          @click="go(page - 1)"
        >
          <Icon name="back" />
        </button>
        <span>{{ page }} / {{ pages }}</span>
        <button
          class="icon"
          data-do="nextPage"
          :title="L.nextPage"
          :aria-label="L.nextPage"
          :disabled="page === pages"
          @click="go(page + 1)"
        >
          <Icon name="next" />
        </button>
      </div>
    </div>
  </section>
</template>
