import { reactive, ref, watch } from 'vue'
import { cueSfx, loadPref, pref } from './catalog'

const defaults = cueSfx.defaults.cues
function loadSettings() {
  const settings = structuredClone(defaults)
  try {
    const stored = JSON.parse(loadPref('cues', '{}'))
    for (const [key, item] of Object.entries(settings)) {
      const saved = stored?.[key]
      if (typeof saved?.visible === 'boolean') item.visible = saved.visible
      if (item.sound !== null && typeof saved?.sound === 'boolean') item.sound = saved.sound
    }
  } catch {}
  return settings
}

export const cueSettings = reactive(loadSettings())
export const replyRomaji = ref(loadPref('replyRomaji', '0') === '1')
watch(cueSettings, () => pref('cues', JSON.stringify(cueSettings)))
watch(replyRomaji, (v) => pref('replyRomaji', v ? '1' : '0'))
export function resetCues() {
  Object.assign(cueSettings, structuredClone(defaults))
  replyRomaji.value = false
}
