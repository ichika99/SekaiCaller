import { defineConfig, normalizePath } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'node:path'
import { buildContent } from './tools/build.mjs'

export default defineConfig(({ isPreview }) => {
  if (!isPreview) buildContent()
  return {
    root: 'src',
    base: './',
    publicDir: '../.generated',
    plugins: [
      vue({ template: { transformAssetUrls: false } }),
      {
        name: 'sekaicaller-content',
        configureServer(server) {
          const inputs = ['source', 'assets'].map((dir) => normalizePath(resolve(dir)))
          server.watcher.add(inputs)
          // Importing a setlist can add many covers in one batch.
          let rebuild
          server.watcher.on('all', (_, path) => {
            if (!inputs.some((dir) => normalizePath(path).startsWith(dir + '/'))) return
            clearTimeout(rebuild)
            rebuild = setTimeout(() => {
              try {
                buildContent()
                server.ws.send({ type: 'full-reload' })
              } catch (error) {
                server.config.logger.error(String(error))
              }
            }, 200)
          })
          server.httpServer?.once('close', () => clearTimeout(rebuild))
        },
      },
    ],
    server: {
      host: '127.0.0.1',
      port: 4174,
      fs: { allow: ['src', 'node_modules', '.generated'].map((dir) => resolve(dir)) },
    },
    preview: { host: '127.0.0.1', port: 4184 },
    build: { outDir: '../dist', emptyOutDir: true, target: 'es2022' },
  }
})
