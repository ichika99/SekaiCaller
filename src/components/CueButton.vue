<script setup lang="ts">
import { computed } from 'vue'
import { calls, time } from '../catalog'
import { replyRomaji } from '../cueSettings'
import { position, seek } from '../player'
import { splitCueWords } from '../romaji'
import { cuePoints } from '../editor/sheet-rules.mjs'
import type { Cue } from '../types'

import Icon from './Icon.vue'
const {
  cue: c,
  index,
  name,
  vocal,
  until,
} = defineProps<{ cue: Cue; index: number; name: string; vocal: boolean; until: number }>()
const lead = 0.89
const points = computed(() => cuePoints(c))
const start = computed(() => points.value[0] ?? c.at)
const active = computed(() => position.value >= start.value && position.value < until)
// Spaces only separate responses when the chart supplies separate hits.
const romaji = computed(() => (c.kind === 'reply' && replyRomaji.value ? c.romaji : undefined))
const words = computed(() => splitCueWords(c.label, points.value.length > 1, romaji.value))
const repeated = computed(() => {
  if (c.kind !== 'reply' || points.value.length <= 6) return
  if (words.value.every(word => word.text === words.value[0].text)) return words.value[0]
})
const state = computed(() => {
  const t = position.value
  if (t >= until) return ''
  if (!active.value) return t >= start.value - lead ? 'soon' : ''
  return points.value.some((h) => h <= t && t < h + 0.12) ? 'beat' : 'on'
})
const preparation = computed(() => {
  if (state.value === 'soon' && (c.kind === 'reply' || c.kind === 'sing'))
    return { '--ready': 1 - (start.value - position.value) / lead }
})
const syllable = computed(() =>
  c.kind === 'reply' || c.kind === 'alert'
    ? active.value
      ? points.value.findLastIndex((h) => h <= position.value)
      : -1
    : undefined,
)
</script>
<template>
  <button
    :data-cue="index"
    :data-state="state"
    :data-syllable="syllable"
    :title="time(start) + ' · ' + name"
    class="cue"
    :class="c.kind"
    :style="preparation"
    @click="seek(start - lead)"
  >
    <Icon :name="c.kind" :size="16" />{{ vocal ? calls[c.kind][0] : name
    }}<strong v-if="vocal && c.kind !== 'sing'" lang="ja"
      ><template v-if="c.kind === 'alert'">
        <template v-for="(word, i) in ['Hai', 'Se-no', 'Hai', 'Hai', 'Hai', 'Hai', 'Hai', 'Hai']" :key="i"
          >{{ ['', '　', '　', '-', '-'][i] }}<em :class="{ saying: i === syllable }">{{ word }}</em></template
        >
      </template>
      <template v-else-if="repeated"
        ><em :class="{ saying: state === 'beat' }"
          ><component v-for="(p, k) in repeated.parts" :key="k" :is="p.reading ? 'ruby' : 'span'"
            >{{ p.text }}<rt v-if="p.reading" lang="ja-Latn" aria-hidden="true">{{ p.reading }}</rt></component
          ></em
        >
        {{ active ? (syllable ?? -1) + 1 + '/' : '×' }}{{ points.length }}</template
      ><template v-else
        ><template v-for="(word, i) in words" :key="i"
          >{{ i ? ' ' : '' }}<em :class="{ saying: i === syllable }"
            ><component v-for="(p, k) in word.parts" :key="k" :is="p.reading ? 'ruby' : 'span'"
              >{{ p.text }}<rt v-if="p.reading" lang="ja-Latn" aria-hidden="true">{{ p.reading }}</rt></component
            ></em
          ></template
        ></template
      ></strong
    >
  </button>
</template>
