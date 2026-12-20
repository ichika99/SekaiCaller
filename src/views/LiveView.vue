<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  L,
  format,
  site,
  shows,
  seriesId,
  fmtShow,
  showInfo,
  editionLabel,
  seriesName,
  songsById,
  searchable,
} from '../catalog'
import type { Show, Song } from '../types'
import Icon from '../components/Icon.vue'
import Units from '../components/Units.vue'
import Readiness from '../components/Readiness.vue'
import SearchBox from '../components/SearchBox.vue'

const props = defineProps<{ show?: Show; no: number }>()
defineEmits<{ select: [song: Song, origin: string] }>()
const series = ref(''),
  year = ref(''),
  query = ref('')
watch(
  () => [props.show, props.no],
  () => (query.value = ''),
)

const yearOf = (s: Show) => s.date.slice(0, 4)
const cardId = (s: Show) => [seriesId(s), yearOf(s), s.series === 'connect' ? s.name : ''].join('/')
const byCard = new Map<string, Show[]>()
for (const s of [...shows].sort((a, b) => a.date.localeCompare(b.date))) {
  const id = cardId(s)
  if (!byCard.has(id)) byCard.set(id, [])
  byCard.get(id)!.push(s)
}

function cardTitle(s: Show) {
  if (s.series === 'colorful') return editionLabel(s) + ' · ' + s.name
  if (s.series === 'thanks') return format('anniversary', editionLabel(s))
  return s.name
}

function sameProgram(a: Show, b: Show) {
  return a.entries.length === b.entries.length && a.entries.every((e, i) => {
    const other = b.entries[i]
    return e.songId === other.songId && e.title === other.title && e.encore === other.encore
  })
}

// Annual cards use two rows. Keep the first date full-width when there are three entries.
function pairSlots(key: string, total: number, index: number) {
  if (total === 2 && (key === 'symphony' || key === 'thanks')) return false
  return total % 2 === 0 || index > 0
}

function setlists(dates: Show[]) {
  const slots: { show: Show; label: string }[] = []
  const days = [...new Set(dates.filter((s) => s.slot !== 'eve').map((s) => s.date))]
  for (const s of dates) {
    const previous = slots.at(-1)
    if (
      previous?.show.slot === 'day' && s.slot === 'night' &&
      previous.show.city === s.city && previous.show.date === s.date && sameProgram(previous.show, s)
    ) {
      previous.label = L.sharedSet
      continue
    }
    let label = L[s.slot]
    if (s.series === 'thanks' && days.length > 1 && s.slot !== 'eve') {
      const day = format('festivalDay', days.indexOf(s.date) + 1)
      label = s.slot === 'specialLive' ? day : day + ' · ' + label
    }
    slots.push({ show: s, label })
  }
  return slots
}
const cards = [...byCard.values()]
  .map((dates) => ({ first: dates[0], slots: setlists(dates) }))
  .sort((a, b) => b.first.date.localeCompare(a.first.date))
const years = computed(() => {
  const matching = cards.filter(({ first }) => !series.value || series.value === first.series)
  return [...new Set(matching.map(({ first }) => yearOf(first)))]
})
function selectSeries(key: string) {
  series.value = key
  if (!years.value.includes(year.value)) year.value = ''
}
const groups = computed(() =>
  Object.keys(site.series)
    .filter((key) => !series.value || key === series.value)
    .map((key) => ({
      key,
      cards: cards.filter(({ first }) => first.series === key && (!year.value || yearOf(first) === year.value)),
    }))
    .filter((group) => group.cards.length),
)
const count = computed(() => groups.value.flatMap((g) => g.cards.flatMap((c) => c.slots)).length)
const siblings = computed(() => props.show ? byCard.get(cardId(props.show))! : [])
function switchShow(event: Event) {
  location.hash = '#live/' + (event.target as HTMLSelectElement).value
}
const rows = computed(
  () =>
    props.show?.entries
      .map((e) => ({ e, s: songsById.get(e.songId ?? '') }))
      .filter(({ e, s }) => searchable(s ?? e.title ?? '', query.value) !== 99) ?? [],
)
</script>
<template>
  <section v-if="!show" class="listing liveIndex">
    <div class="list-title">
      <h1>{{ L.live }}</h1>
      <span aria-live="polite">{{ format('setlistCount', count) }}</span>
      <select id="liveYear" v-model="year" :aria-label="L.allYears">
        <option value="">{{ L.allYears }}</option>
        <option v-for="y in years" :key="y">{{ y }}</option>
      </select>
    </div>
    <div id="liveSeries" role="group" :aria-label="L.allSeries">
      <button
        v-for="k in ['', ...Object.keys(site.series)]"
        :key="k"
        :data-series="k"
        :aria-pressed="series === k"
        @click="selectSeries(k)"
      >{{ k ? seriesName(k) : L.allSeries }}</button>
    </div>
    <section v-for="group in groups" :key="group.key">
      <h2 class="series"><Icon name="live" />{{ seriesName(group.key) }}</h2>
      <div class="ticketGrid">
        <article v-for="{ first, slots } in group.cards" :key="first.id" class="ticket paper">
          <img class="poster" :src="first.poster" alt="" loading="lazy" />
          <h3><time>{{ yearOf(first) }}</time>{{ cardTitle(first) }}</h3>
          <div class="slots">
            <a
              v-for="({ show: s, label }, index) in slots"
              :class="{ paired: pairSlots(group.key, slots.length, index) }"
              :key="s.id"
              :href="'#live/' + s.id"
              :aria-label="[fmtShow(s), L[s.city], s.date, label, format('count', s.entries.length)].join(' · ')"
            >
              <span class="slotDate">
                <time :datetime="s.date">{{ s.date.slice(5).replace('-', '.') }}</time>
                <b>{{ L[s.city] }}</b>
              </span>
              <span class="slotLabel">{{ label }}</span>
              <small>{{ format('count', s.entries.length) }}</small>
              <Icon name="next" :size="15" />
            </a>
          </div>
        </article>
      </div>
    </section>
  </section>
  <section v-else class="listing showPage">
    <a class="backLink" href="#live"><Icon name="back" :size="18" />{{ L.shows }}</a>
    <div class="paper">
      <div class="programHead">
        <img class="poster" :src="show.poster" alt="" />
        <div class="programInfo">
          <h1>{{ fmtShow(show) }}</h1>
          <small
            >{{ showInfo(show) }} · {{ format('count', show.entries.length) }}　<a
              class="link"
              :href="show.source"
              target="_blank"
              rel="noopener"
              >{{ L.source }} <Icon name="external" :size="13" /></a
          ></small>
        </div>
        <div class="programTools">
          <select v-if="siblings.length > 1" :value="show.id" :aria-label="L.switchShow" @change="switchShow">
            <option v-for="s in siblings" :key="s.id" :value="s.id">
              {{ s.date.slice(5) }} · {{ L[s.city] }} · {{ L[s.slot] }}
            </option>
          </select>
          <SearchBox id="showQ" v-model="query" :label="L.showQuery" />
        </div>
      </div>
      <div id="program">
        <template v-for="({ s, e }, i) in rows" :key="e.no">
          <div v-if="e.encore && !rows[i - 1]?.e.encore" class="encore">{{ L.encore }}</div>
          <div :id="'track-' + e.no" class="programRow" :class="{ focused: no === e.no }">
            <span class="number">{{ String(e.no).padStart(2, '0') }}</span>
            <template v-if="s">
              <button
                class="track-title"
                :data-title="s.id"
                @click="$emit('select', s, '/' + show.id + '/' + e.no)"
              >
                <img class="cover" :src="s.cover" alt="" loading="lazy" /><span lang="ja">{{ s.title }}</span>
              </button>
              <div class="programTeam"><Units :units="s.units" /></div>
              <Readiness :song="s" :origin="'/' + show.id + '/' + e.no" />
            </template>
            <strong v-else class="programTitle">{{ e.title }}</strong>
          </div>
        </template>
        <div v-if="!rows.length" class="empty">{{ L.noRows }}</div>
      </div>
    </div>
  </section>
</template>
