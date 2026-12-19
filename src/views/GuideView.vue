<script setup lang="ts">
import { L, calls, site } from '../catalog'
import Icon from '../components/Icon.vue'

const videos = ['youtube', 'bilibili'] as const
const notices = ['venueRules', 'seating', 'cheering'] as const
const etiquette = ['seats', 'voice', 'lights', 'recording']
const actions = [
  'tap', 'fast', 'hit', 'jump', 'raise', 'clap', 'ppph', 'alert',
  'sing', 'reply', 'choreo', 'wave', 'special',
]
</script>
<template>
  <section class="listing guide">
    <div class="list-title">
      <h1>{{ L.guide }}</h1>
    </div>
    <section class="paper lesson">
      <div>
        <h2>{{ L.officialGuide }}</h2>
        <p>{{ L.lessonIntro }}</p>
      </div>
      <div class="videos">
        <a v-for="key in videos" :key="key" :href="site.guideLinks[key]" target="_blank" rel="noopener noreferrer">
          <Icon name="play" :size="15" />
          <span>{{ L[key] }}<small>{{ L[key + 'Credit'] }}</small></span>
          <Icon name="external" :size="15" />
        </a>
      </div>
    </section>

    <h2 class="subTitle">{{ L.actions }}</h2>
    <p class="guideIntro">{{ L.actionIntro }}</p>
    <div class="paper glossary">
      <article v-for="kind in actions" :key="kind">
        <h3 class="cue" :class="kind"><Icon :name="kind" :size="17" />{{ calls[kind][0] }}</h3>
        <p>{{ calls[kind][1] }}</p>
      </article>
    </div>

    <h2 class="subTitle">{{ L.rules }}</h2>
    <p class="guideIntro">{{ L.rulesIntro }}</p>
    <div class="paper rules">
      <article v-for="key in etiquette" :key="key">
        <h3>{{ L[key + 'Title'] }}</h3>
        <p>{{ L[key + 'Rule'] }}</p>
      </article>
      <div class="notices">
        <a v-for="key in notices" :key="key" :href="site.guideLinks[key]" class="link" target="_blank" rel="noopener noreferrer">
          {{ L[key] }} <Icon name="external" :size="14" />
        </a>
      </div>
    </div>
  </section>
</template>
