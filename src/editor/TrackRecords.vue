<script setup lang="ts">
import { computed } from 'vue'
import words from '../../source/locales/editor/zh-CN.json'
import type { References, Review } from './records'
import { clock } from './useAudio'
import { renderSpecialNote } from './special-note.mjs'
import './special-note.css'

const { references, review, saving } = defineProps<{ references: References; review: Review; saving: boolean }>()
defineEmits<{ jump: [time: number]; commitNote: [] }>()
const specialNote = defineModel<string>({ required: true })
const preview = computed(() => renderSpecialNote(specialNote.value))
const external = (url: string) => /^https?:\/\//i.test(url)
const entries = computed(() => [
  ...review.changes.map(({ at, kind, basis, refs, remove, set, ...fields }) => ({
    at, kind, basis, refs, action: remove ? words.deletion : words.change,
    time: set?.at ?? at, fields: remove ? null : set ?? fields, id: '',
  })),
  ...(review.additions ?? []).map(({ id, cue, basis, refs }) => ({
    at: cue.at, kind: cue.kind, basis, refs, action: words.addition, time: cue.at, fields: cue, id,
  })),
].sort((a, b) => a.time - b.time))
</script>

<template>
  <details class="panel track-note">
    <summary>{{ words.specialNote }}<small v-if="specialNote.trim()">{{ words.activeNote }}</small></summary>
    <p class="muted">{{ words.publicHint }}</p>
    <div class="record-columns">
      <label>Markdown
        <textarea v-model="specialNote" :aria-label="words.specialNote + ' Markdown'" :placeholder="words.noteExample" :disabled="saving" rows="6" @change="$emit('commitNote')"></textarea>
      </label>
      <div>{{ words.preview }}
        <div v-if="preview" class="note-content" v-html="preview"></div>
        <div v-else class="note-content muted">{{ words.emptyPreview }}</div>
      </div>
    </div>
  </details>

  <p class="muted">{{ words.privateHint }}</p>
  <div class="record-columns">
    <details class="panel">
      <summary>{{ words.references }} <small>references.json</small></summary>
      <div class="records">
        <p>{{ references.songId }} · {{ references.date }}</p>
        <div v-for="key in (['recording','lyrics'] as const)" :key="key">
          <h3>{{ key === 'recording' ? words.recordingSource : words.lyricsSource }}</h3>
          <a v-if="external(references[key])" :href="references[key]" target="_blank" rel="noreferrer">{{ references[key] }}</a>
          <span v-else>{{ references[key] }}</span>
        </div>
        <div v-for="key in (['draft','check'] as const)" :key="key">
          <h3>{{ words[key] }} · {{ references[key].length }}</h3>
          <p v-if="!references[key].length">{{ words.none }}</p>
          <article v-for="item in references[key]" :key="item.id">
            <strong>{{ item.id }}</strong> · {{ item.note }}
            <div><a v-if="external(item.url)" :href="item.url" target="_blank" rel="noreferrer">{{ item.url }}</a>
              <span v-else>{{ item.url }}</span></div>
          </article>
        </div>
      </div>
    </details>
    <details class="panel">
      <summary>{{ words.review }} · {{ entries.length }} <small>review.json</small></summary>
      <div class="records">
        <p>draftSha256 · <code>{{ review.draftSha256 }}</code></p>
        <div v-if="review.sections">
          <h3>{{ words.sections }}</h3>
          <button v-for="s in review.sections" :key="s.at" @click="$emit('jump', s.at)">{{ clock(s.at) }} {{ s.name }}</button>
        </div>
        <p v-if="!entries.length && !review.sections">{{ words.none }}</p>
        <article v-for="entry in entries" :key="entry.id || entry.kind + entry.at">
          <button @click="$emit('jump', entry.time)">{{ clock(entry.at) }}{{ entry.time !== entry.at ? ' → ' + clock(entry.time) : '' }}</button>
          <strong>{{ entry.action }} · {{ entry.kind }}</strong>
          <small v-if="entry.id">{{ entry.id }}</small>
          <code v-if="entry.fields">{{ JSON.stringify(entry.fields) }}</code>
          <p>{{ entry.basis }}</p>
          <small v-if="entry.refs.length">{{ words.references }} · {{ entry.refs.join(' · ') }}</small>
        </article>
      </div>
    </details>
  </div>
</template>

<style scoped>
.track-note { margin-top: 12px; }
.track-note > p { margin: 0 14px 8px; }
.track-note .record-columns { padding: 0 14px 14px; }
.record-columns { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; align-items: start; font-size: 13px; }
.record-columns > * { min-width: 0; }
textarea, .note-content {
  display: block; width: 100%; min-height: 154px; margin: 6px 0 0; padding: 10px 12px;
  border: 1px solid var(--edge); border-radius: 8px; background: var(--panel-deep);
}
textarea { resize: vertical; font: 14px/1.55 Consolas, monospace; color: inherit; }
textarea:focus-visible, summary:focus-visible { outline: 2px solid var(--accent); }
.note-content { max-height: 320px; }
summary { padding: 14px; cursor: pointer; font-size: 14px; font-weight: 600; }
small { color: var(--muted); font-weight: 400; }
summary small { margin-left: 6px; }
.records { max-height: 52vh; overflow: auto; padding: 0 14px 12px; overflow-wrap: anywhere; line-height: 1.65; }
.records h3 { font-size: 13px; margin: 12px 0 2px; color: var(--muted); }
.records a, .records strong { color: var(--accent); }
.records button { min-height: 30px; margin: 3px 6px 3px 0; font-variant-numeric: tabular-nums; }
article { padding: 9px 0; border-top: 1px solid var(--edge); }
article code, article small { display: block; margin: 4px 0; color: var(--muted); }
article p { white-space: pre-line; }
@media (max-width: 700px) {
  .record-columns { grid-template-columns: minmax(0, 1fr); }
  .note-content { min-height: 64px; }
}
</style>
