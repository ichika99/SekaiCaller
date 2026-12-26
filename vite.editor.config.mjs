import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'node:path'
import { editorApi } from './tools/editor.mjs'

export default defineConfig({
  root: 'src/editor',
  publicDir: false,
  plugins: [vue(), editorApi()],
  server: {
    host: '127.0.0.1',
    port: 4175,
    strictPort: true,
    cors: false,
    fs: { allow: ['src/editor', 'src/cueRuns.mjs', 'src/components/Icon.vue', 'source/locales/editor', 'node_modules'].map(path => resolve(path)) },
  },
})
