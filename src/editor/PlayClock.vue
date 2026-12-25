<script setup lang="ts">
import { nextTick, ref } from 'vue'
import words from '../../source/locales/editor/zh-CN.json'
import Glyph from './Glyph.vue'
import { clock, roundTime } from './useAudio'

const props = defineProps<{ position: number; duration: number }>()
const emit = defineEmits<{ jump: [time: number] }>()
const editing = ref(false), invalid = ref(false), value = ref('')
const input = ref<HTMLInputElement>(), button = ref<HTMLButtonElement>()

async function edit() {
  value.value = clock(props.position)
  invalid.value = false
  editing.value = true
  await nextTick()
  input.value?.focus({ preventScroll: true })
  input.value?.select()
}
function parseTime(text: string) {
  const match = /^(?:(\d+):)?(\d+)(?:\.(\d{1,3}))?$/.exec(text.normalize('NFKC').trim())
  if (!match || (match[1] && (match[2].length > 2 || Number(match[2]) >= 60))) return NaN
  return roundTime(Number(match[1] ?? 0) * 60 + Number(match[2]) + Number('0.' + (match[3] ?? '0')))
}
async function keydown(e: KeyboardEvent) {
  if (e.isComposing || (e.key !== 'Enter' && e.key !== 'Escape')) return
  e.preventDefault()
  if (e.key === 'Enter') {
    const time = parseTime(value.value)
    if (!Number.isFinite(time) || time > props.duration) {
      invalid.value = true
      input.value?.select()
      return
    }
    emit('jump', time)
  }
  editing.value = false
  await nextTick()
  button.value?.focus({ preventScroll: true })
}
</script>

<template>
  <div class="clock">
    <template v-if="editing">
      <input ref="input" v-model="value" type="text" autocomplete="off" spellcheck="false"
        :aria-label="words.goToTime" :title="words.timeExample" :aria-invalid="invalid"
        :aria-describedby="invalid ? 'clock-error' : undefined"
        @input="invalid = false" @keydown="keydown" @blur="editing = false" />
      <span v-if="invalid" id="clock-error" role="alert">{{ words.timeError }}</span>
    </template>
    <button v-else ref="button" :title="words.goToTime + ' · ' + words.timeExample"
      :aria-label="words.goToTime + ' ' + clock(position)" @click="edit">
      <strong>{{ clock(position) }}</strong>
      <small>/ {{ clock(duration, 0) }}</small>
      <Glyph name="edit" :size="15" />
    </button>
  </div>
</template>

<style scoped>
.clock { position: relative; width: 138px; height: 44px; font-variant-numeric: tabular-nums; }
.clock button, .clock input { width: 100%; height: 100%; }
.clock button {
  display: grid; grid-template-columns: 1fr auto; gap: 1px 6px; padding: 2px 6px;
  text-align: left; background: transparent; border-color: transparent;
}
.clock strong { font-size: 20px; line-height: 1.1; }
.clock small { color: var(--muted); font-size: 11px; }
.clock svg { grid-area: 1 / 2 / span 2; color: var(--muted); }
.clock input[type=text] { font-size: 19px; }
.clock input[aria-invalid=true] { outline-color: var(--danger); }
.clock #clock-error {
  position: absolute; top: calc(100% + 6px); left: 50%; z-index: 10; transform: translateX(-50%);
  background: var(--panel-deep); color: var(--danger); border: 1px solid var(--edge); border-radius: 6px;
  padding: 6px 9px; font-size: 12px; white-space: nowrap;
}
</style>
