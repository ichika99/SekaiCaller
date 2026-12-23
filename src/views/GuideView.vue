<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { L, calls, site } from '../catalog'
import Icon from '../components/Icon.vue'

const videos = ['youtube', 'bilibili'] as const
const notices = ['venueRules', 'seating', 'cheering'] as const
const etiquette = ['seats', 'voice', 'lights', 'recording']
const actions = [
  'tap', 'fast', 'hit', 'jump', 'raise', 'clap', 'ppph', 'alert',
  'sing', 'reply', 'choreo', 'wave', 'special',
]
const patterns = {
  tap: ['forward', 'back', 'forward', 'back'],
  fast: ['quick', 'quick', 'quick', 'quick'],
  hit: ['back', 'strike', 'back', 'strike'],
  jump: ['back', 'lift', 'back', 'lift'],
  raise: ['low', 'rise', 'high', 'lower'],
}
const beat = ref(0)
const running = ref(false)
let timer: number
function toggleDemo() {
  running.value = !running.value
  if (running.value) {
    beat.value ||= 1
    timer = window.setInterval(() => { beat.value = beat.value % 4 + 1 }, 600)
  } else window.clearInterval(timer)
}
onBeforeUnmount(() => window.clearInterval(timer))
</script>
<template>
  <section class="listing guide">
    <div class="list-title">
      <h1>{{ L.guide }}</h1>
    </div>
    <section class="paper lesson">
      <div class="teachArt"><img src="assets/stage/vs.webp" alt="" /></div>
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
    <section class="paper beatDemo">
      <div class="beatCopy">
        <h3 id="demoTitle">{{ L.beatDemo }}</h3>
        <p>{{ L.beatDemoHint }}</p>
        <button class="plain" aria-controls="beatExample" @click="toggleDemo">
          <Icon :name="running ? 'pause' : 'play'" :size="15" />{{ running ? L.pause : L.play }}
        </button>
      </div>
      <table id="beatExample" aria-labelledby="demoTitle">
        <thead>
          <tr>
            <th scope="col">{{ L.sfxKind }}</th>
            <th v-for="n in 4" :key="n" scope="col" :aria-current="beat === n ? 'step' : undefined">{{ n }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(steps, kind) in patterns" :key="kind">
            <th scope="row"><Icon :name="kind" :size="15" />{{ calls[kind][0] }}</th>
            <td v-for="(step, i) in steps" :key="i" :class="{ active: beat === i + 1, rest: step === 'back' }">{{ L['demo.' + step] }}</td>
          </tr>
        </tbody>
      </table>
    </section>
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
