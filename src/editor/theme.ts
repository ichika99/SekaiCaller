import { onBeforeUnmount, ref, watchEffect } from 'vue'

const storageKey = 'pjsk.editor.theme'

export function useTheme() {
  const system = window.matchMedia('(prefers-color-scheme: light)')
  let saved: string | null = null
  try { saved = localStorage.getItem(storageKey) } catch {}
  const hasPreference = saved === 'light' || saved === 'dark'
  const light = ref(hasPreference ? saved === 'light' : system.matches)
  const followSystem = () => { light.value = system.matches }
  if (!hasPreference) system.addEventListener('change', followSystem)
  onBeforeUnmount(() => system.removeEventListener('change', followSystem))

  watchEffect(() => {
    const root = document.documentElement
    root.dataset.theme = light.value ? 'light' : 'dark'
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    if (meta) meta.content = getComputedStyle(root).getPropertyValue('--page').trim()
  })

  function toggleTheme() {
    system.removeEventListener('change', followSystem)
    light.value = !light.value
    try { localStorage.setItem(storageKey, light.value ? 'light' : 'dark') } catch {}
  }

  return { light, toggleTheme }
}
