<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import words from '../../source/locales/editor/zh-CN.json'
import { fillJumpHits, jumpInterval } from './jump-hits.mjs'
import type { Cue } from '../types'
import Glyph from './Glyph.vue'

const props = defineProps<{ cue: Cue; peaks?: Float32Array; duration: number; disabled: boolean; loading: boolean }>()
const emit = defineEmits<{ apply: [hits: number[]] }>()
const scale = ref(1)
watch(() => props.cue, () => { scale.value = 1 })
const single = computed(() => props.cue.hits?.length === 1)
const interval = computed(() => jumpInterval(props.cue, props.peaks, props.duration))
const filled = computed(() => interval.value && fillJumpHits(props.cue, interval.value * scale.value))
const added = computed(() => filled.value ? filled.value.length - (props.cue.hits?.length ?? 0) : 0)
const hint = computed(() => {
  if (single.value && props.loading) return words.waveLoading
  if (!interval.value) return single.value ? words.markSecond : words.unevenHits
  if (!filled.value) return words.tooManyHits
  return added.value ? words.availableHits.replace('{n}', String(added.value)) : words.noMissingHits
})
const spacing = (seconds: number) => words.hitSpacing.replace('{s}', seconds.toFixed(3))
</script>

<template>
  <div class="jump-fill">
    <button :title="words.fillHint" :disabled="disabled || !added" @click="filled && emit('apply', filled)">
      <Glyph name="waveform" :size="14" />{{ words.fillHits }}
    </button>
    <template v-if="interval">
      <select v-if="single" v-model.number="scale" :aria-label="words.jumpSpacing" :disabled="disabled">
        <option v-for="factor in [0.5, 1, 2]" :key="factor" :value="factor" :disabled="interval * factor < 0.25">
          {{ spacing(interval * factor) }}
        </option>
      </select>
      <span v-else>{{ spacing(interval) }}</span>
    </template>
    <span role="status">{{ hint }}</span>
  </div>
</template>

<style scoped>
.jump-fill { display: flex; align-items: center; flex-wrap: wrap; gap: 5px 8px; margin-top: 7px; font-size: 12px; color: var(--muted); }
.jump-fill button, .jump-fill select { min-height: 29px; font-size: inherit; color: var(--ink); padding-inline: 7px; }
.jump-fill button { color: var(--hand); gap: 5px; }
.jump-fill [role=status] { flex: 1 0 6em; }
</style>
