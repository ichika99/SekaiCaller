<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { L, time } from '../catalog'
import {
  song,
  sheet,
  fullPlayer,
  lastSongLink,
  playing,
  keepPlaying,
  section,
  duration,
  position,
  dragging,
  volume,
  muted,
  rate,
  toggle,
  toggleKeep,
  toggleMute,
  gotoSection,
  seek,
  changeRate,
  changeVolume,
} from '../player'
import { mode, vol, useCueSfx } from '../useCueSfx'
import IconButton from './IconButton.vue'
import HitTimeline from './HitTimeline.vue'

defineEmits<{ sfx: [] }>()
useCueSfx()
const preview = ref(0),
  open = ref(false)
const now = computed(() => (dragging.value ? preview.value : position.value))
const percent = computed(() => volume.value + '%')
function scrub(e: Event) {
  preview.value = (e.target as HTMLInputElement).valueAsNumber
  dragging.value = true
}
function commit(e: Event) {
  dragging.value = false
  seek((e.target as HTMLInputElement).valueAsNumber)
}
function close() {
  open.value = false
}
function outside(e: MouseEvent) {
  if (!(e.target as Element).closest('.volumeBox')) close()
}
function escape(e: KeyboardEvent) {
  if (e.key === 'Escape' && open.value) {
    close()
    document.querySelector<HTMLElement>('#volumeButton')?.focus()
  }
}
onMounted(() => {
  document.addEventListener('click', outside)
  document.addEventListener('keydown', escape)
  window.addEventListener('hashchange', close)
})
onBeforeUnmount(() => {
  document.removeEventListener('click', outside)
  document.removeEventListener('keydown', escape)
  window.removeEventListener('hashchange', close)
})
</script>
<template>
  <footer class="dock" :class="{ mini: !fullPlayer }" :hidden="!sheet">
    <HitTimeline v-if="fullPlayer" />
    <div v-if="sheet" class="player">
      <a
        class="nowPlaying"
        :href="lastSongLink"
        :title="L.openSong"
        :aria-label="L.openSong + ' · ' + song.title"
        ><img class="cover" :src="song.cover" alt="" /><span
          ><b lang="ja">{{ song.title }}</b
          ><small>{{ song.artist }}</small></span
        ></a
      >
      <div class="transport">
        <IconButton action="prev" icon="prev" :label="L.prev" @click="gotoSection(section - 1)" />
        <IconButton
          action="toggle"
          id="toggle"
          class="play"
          :icon="playing ? 'pause' : 'play'"
          :size="playing ? 21 : 19"
          :label="playing ? L.pause : L.play"
          @click="toggle"
        />
        <IconButton action="next" icon="skip" :label="L.next" @click="gotoSection(section + 1)" />
      </div>
      <time id="now">{{ time(now) }}</time>
      <div class="seek">
        <input
          type="range"
          id="progress"
          min="0"
          :max="duration"
          step=".01"
          :value="now"
          :aria-label="L.position"
          :style="{ '--pos': (100 * now) / duration + '%' }"
          @input="scrub"
          @change="commit"
          @pointercancel="dragging = false"
        />
        <div class="ticks">
          <i
            v-for="s in sheet.sections.slice(1)"
            :key="s.at"
            :style="{ left: (100 * s.at) / duration + '%' }"
          ></i>
        </div>
      </div>
      <time id="total">{{ time(Math.round(duration)) }}</time>
      <div class="extras">
        <select
          id="rate"
          :value="rate"
          :aria-label="L.rate"
          @change="changeRate(Number(($event.target as HTMLSelectElement).value))"
        >
          <option v-for="v in [0.5, 0.75, 1, 1.25, 1.5]" :key="v" :value="v">{{ v }}×</option>
        </select>
        <button
          id="keepPlaying"
          class="compactSwitch"
          role="switch"
          :aria-checked="keepPlaying"
          :aria-label="L.keepPlayingHint"
          :title="L.keepPlayingHint"
          @click="toggleKeep"
        >
          {{ L.keepPlaying }}<i></i>
        </button>
        <IconButton
          action="sfxSettings"
          id="sfxBtn"
          icon="waves"
          :size="18"
          :label="L.sfx"
          :class="{ off: mode === 'off' || !vol }"
          @click="$emit('sfx')"
        />
        <div
          class="volumeBox"
          :class="{ open }"
          @focusout="!($event.currentTarget as HTMLElement).contains($event.relatedTarget as Node) && close()"
        >
          <IconButton
            action="volumePanel"
            id="volumeButton"
            :icon="muted ? 'mute' : 'sound'"
            :label="L.volume"
            :aria-expanded="open"
            aria-controls="volumePanel"
            @click="open = !open"
          />
          <div id="volumePanel">
            <IconButton
              action="mute"
              id="mute"
              :icon="muted ? 'mute' : 'sound'"
              :label="muted ? L.unmute : L.mute"
              @click="toggleMute"
            />
            <input
              type="range"
              id="volume"
              min="0"
              max="100"
              step="1"
              :aria-label="L.volume"
              :aria-valuetext="percent"
              :title="percent"
              :style="{ '--pos': percent }"
              :value="volume"
              @input="changeVolume(($event.target as HTMLInputElement).valueAsNumber)"
            />
            <output>{{ percent }}</output>
          </div>
        </div>
      </div>
    </div>
  </footer>
</template>
