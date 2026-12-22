<script setup lang="ts">
import { computed } from 'vue'
import { calls, time } from '../catalog'
import { position, seek } from '../player'
import { isIntervalKind } from '../editor/sheet-rules.mjs'
import type { Cue } from '../types'

import Icon from './Icon.vue'
const {
  cue: c,
  index,
  name,
  vocal,
  until,
} = defineProps<{ cue: Cue; index: number; name: string; vocal: boolean; until: number }>()
const active = computed(() => position.value >= c.at && position.value < until)
const repeated = computed(() => {
  if (c.kind !== 'reply' || !c.hits || c.hits.length <= 6) return
  const words = c.label.split(' ')
  if (words.every((word) => word === words[0])) return words[0]
})
const state = computed(() => {
  const t = position.value
  if (t >= until) return ''
  if (!active.value) return t >= c.at - 0.89 && t < c.at ? 'soon' : ''
  return !isIntervalKind(c.kind) && c.hits?.some((h) => h <= t && t < h + 0.12) ? 'beat' : 'on'
})
const syllable = computed(() =>
  (c.kind === 'reply' || c.kind === 'alert') && c.hits
    ? active.value
      ? c.hits.findLastIndex((h) => h <= position.value)
      : -1
    : undefined,
)
</script>
<template>
  <button
    :data-cue="index"
    :data-state="state"
    :data-syllable="syllable"
    :title="time(c.at) + ' · ' + name"
    class="cue"
    :class="c.kind"
    @click="seek(c.at - 0.89)"
  >
    <Icon :name="c.kind" :size="16" />{{ vocal ? calls[c.kind][0] : name
    }}<strong v-if="vocal && c.kind !== 'sing'" lang="ja"
      ><template v-if="c.kind === 'alert'">
        <template v-for="(word, i) in ['Hai', 'Se-no', 'Hai', 'Hai', 'Hai', 'Hai', 'Hai', 'Hai']" :key="i"
          >{{ ['', '　', '　', '-', '-'][i] }}<em :class="{ saying: i === syllable }">{{ word }}</em></template
        >
      </template>
      <template v-else-if="repeated && c.hits"
        ><em :class="{ saying: state === 'beat' }">{{ repeated }}</em>
        {{ active ? (syllable ?? -1) + 1 + '/' : '×' }}{{ c.hits.length }}</template
      ><template v-else-if="c.hits"
        ><template v-for="(word, i) in c.label.split(' ')" :key="i"
          >{{ i ? ' ' : '' }}<em :class="{ saying: i === syllable }">{{ word }}</em></template
        ></template
      ><template v-else>{{ c.label }}</template></strong
    >
  </button>
</template>
