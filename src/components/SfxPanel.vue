<script setup lang="ts">
import Icon from './Icon.vue'
import { cueSettings, replyRomaji, resetCues } from '../cueSettings'
import { L, calls } from '../catalog'
import { mode, vol, sfxOffset, bumpLead, testSfx, audible } from '../useCueSfx'
</script>
<template>
  <div class="sfxPanel">
    <div class="sfxRow">
      <span>{{ L.sfxMode }}</span>
      <div class="sfxCtrl">
        <select id="sfxMode" v-model="mode" :aria-label="L.sfxMode">
          <option value="off">{{ L.sfxOff }}</option>
          <option value="hands">{{ L.sfxHands }}</option>
          <option value="all">{{ L.sfxAll }}</option>
        </select>
      </div>
    </div>
    <div class="sfxRow">
      <span>{{ L.sfxVol }}</span>
      <div class="sfxCtrl">
        <input
          type="range"
          id="sfxVolume"
          min="0"
          max="100"
          step="1"
          :value="Math.round(vol * 100)"
          :aria-label="L.sfxVol"
          @input="vol = ($event.target as HTMLInputElement).valueAsNumber / 100"
        />
        <output class="sfxOut" id="sfxLevel">{{ Math.round(vol * 100) }}%</output>
      </div>
    </div>
    <div class="sfxRow">
      <span>{{ L.sfxLead }}</span>
      <div class="sfxCtrl">
        <button type="button" class="sfxStep" data-do="sfxLess" :aria-label="L.sfxLess" @click="bumpLead(-1)">
          −
        </button>
        <output class="sfxOut" id="sfxLeadVal">{{ sfxOffset > 0 ? '+' : '' }}{{ sfxOffset }} ms</output>
        <button type="button" class="sfxStep" data-do="sfxMore" :aria-label="L.sfxMore" @click="bumpLead(1)">
          +
        </button>
      </div>
    </div>
    <div class="sfxRow">
      <span>{{ L.replyRomaji }}</span>
      <div class="sfxCtrl">
        <button
          type="button"
          id="replyRomajiToggle"
          role="switch"
          :aria-checked="replyRomaji"
          :aria-label="L.replyRomaji"
          @click="replyRomaji = !replyRomaji"
        ></button>
      </div>
    </div>
    <div class="sfxHint">
      <span>{{ L.sfxHint }}</span>
      <button type="button" @click="resetCues">{{ L.sfxReset }}</button>
    </div>
    <div class="cueOptions">
      <div class="cueOption headings">
        <span>{{ L.sfxKind }}</span><span>{{ L.sfxShow }}</span>
        <span>{{ L.sfxSound }}</span><span>{{ L.sfxTest }}</span>
      </div>
      <div v-for="(item, key) in cueSettings" :key="key" class="cueOption" :data-kind="key">
        <span class="cue" :class="key"><Icon :name="key" :size="16" />{{ calls[key][0] }}</span>
        <template v-for="field in (['visible', 'sound'] as const)" :key="field">
          <button
            v-if="item[field] !== null" type="button" role="switch"
            :aria-checked="!!item[field]"
            :aria-label="calls[key][0] + ' · ' + (field === 'visible' ? L.sfxShow : L.sfxSound)"
            :class="{ dormant: field === 'sound' && !item.visible }"
            @click="item[field] = !item[field]"
          ></button>
        </template>
        <span v-if="item.sound === null" class="silent">{{ L.sfxSilent }}</span>
        <button v-else type="button" class="sfxPreview" data-do="testSfx"
          :aria-label="L.sfxTest + ' · ' + calls[key][0]" :disabled="!audible(key)"
          @click="testSfx(key)"><Icon name="play" :size="14" /></button>
      </div>
    </div>
  </div>
</template>
