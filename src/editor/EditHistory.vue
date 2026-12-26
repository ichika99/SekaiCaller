<script setup lang="ts">
import { ref, watch } from 'vue'
import words from '../../source/locales/editor/zh-CN.json'
import type { Edit } from './useEditHistory'
import Glyph from './Glyph.vue'

const props = defineProps<{ steps: Edit[]; cursor: number; saved: number; disabled: boolean }>()
const emit = defineEmits<{ restore: [index: number] }>()
const labels = words.history
const trigger = ref<HTMLButtonElement>()
const panel = ref<HTMLElement>()
const open = ref(false)
const key = /Mac/.test(navigator.platform) ? '⌘' : 'Ctrl+'
const hint = (label: string, shortcut: string, step?: Edit) =>
  label + ' (' + key + shortcut + ')' + (step ? ' · ' + step.title : '')

function reveal() {
  if (!open.value || !panel.value || !trigger.value) return
  const rect = trigger.value.getBoundingClientRect()
  panel.value.style.top = rect.bottom + 7 + 'px'
  panel.value.style.right = Math.max(9, Math.min(window.innerWidth - rect.right, window.innerWidth - panel.value.offsetWidth - 9)) + 'px'
  panel.value.querySelector('[aria-current="step"]')?.scrollIntoView({ block: 'nearest' })
}
function toggle() {
  open.value = !!panel.value?.matches(':popover-open')
}
watch([open, () => props.cursor], reveal, { flush: 'post' })
watch(open, (active, _, onCleanup) => {
  if (!active) return
  window.addEventListener('resize', reveal)
  onCleanup(() => window.removeEventListener('resize', reveal))
})
watch(() => props.disabled, disabled => { if (disabled && open.value) panel.value?.hidePopover() })
</script>

<template>
  <div class="history">
    <button class="icon-button" :disabled="disabled || !cursor" :aria-label="words.undo"
      :title="hint(words.undo, 'Z', cursor ? steps[cursor] : undefined)" @click="emit('restore', cursor - 1)"><Glyph name="undo" /></button>
    <button class="icon-button" :disabled="disabled || !steps[cursor + 1]" :aria-label="words.redo"
      :title="hint(words.redo, 'Y', steps[cursor + 1])" @click="emit('restore', cursor + 1)"><Glyph name="redo" /></button>
    <button ref="trigger" class="history-trigger" popovertarget="edit-history" :disabled="disabled" :aria-pressed="open"
      :aria-label="labels.title" :title="labels.title"><Glyph name="history" /><span>{{ labels.button }}</span></button>
    <section id="edit-history" ref="panel" popover="auto" :aria-label="labels.title" @toggle="toggle" @keydown.esc.stop>
      <header>
        <div><h2>{{ labels.title }} <small>{{ cursor }} / {{ steps.length - 1 }}</small></h2>
          <small>{{ labels.hint }}</small></div>
        <button class="icon-button" :aria-label="words.close" popovertarget="edit-history" popovertargetaction="hide"><Glyph name="close" /></button>
      </header>
      <div v-if="open" class="steps">
        <button v-for="(step, i) in steps" :key="i" :aria-current="i === cursor ? 'step' : undefined"
          :class="{ future: i > cursor }" :disabled="disabled" @click="emit('restore', i)">
          <small>{{ i }}</small>
          <span><strong>{{ step.title }}</strong><small v-if="step.detail">{{ step.detail }}</small></span>
          <span class="markers">
            <b v-if="i === cursor">{{ labels.current }}</b>
            <small v-else-if="i > cursor">{{ labels.future }}</small>
            <small v-if="i === saved">{{ labels.saved }}</small>
          </span>
        </button>
      </div>
    </section>
  </div>
</template>

<style scoped>
#edit-history {
  position: fixed; inset: auto; margin: 0; padding: 0; width: min(380px, 100% - 18px);
  color: var(--ink); background: var(--panel); border: 1px solid var(--control-edge); border-radius: 13px;
  box-shadow: 0 14px 42px #080e2433; font-variant-numeric: tabular-nums;
}
header { padding: 12px 14px; border-bottom: 1px solid var(--edge); display: flex; justify-content: space-between; gap: 8px; }
h2 { font-size: 15px; }
small { font-size: 12px; font-weight: 400; color: var(--muted); }
.steps { padding: 6px; max-height: min(52dvh, 450px); overflow: auto; overscroll-behavior: contain; }
.steps button {
  width: 100%; display: grid; grid-template-columns: 30px minmax(0, 1fr) auto; text-align: left; padding: 8px;
  background: transparent; border-color: transparent; white-space: normal; outline-offset: -2px;
}
.steps button[aria-current] { background: var(--selected); border-color: var(--selected-edge); }
.steps span { display: grid; gap: 3px; overflow-wrap: anywhere; }
.steps strong { font-weight: 600; }
.steps .future { color: var(--muted); }
.markers { text-align: right; color: var(--accent); font-size: 12px; }
@media (max-width: 980px) {
  .history-trigger { padding-inline: 7px; }
  .history-trigger span { display: none; }
}
</style>
