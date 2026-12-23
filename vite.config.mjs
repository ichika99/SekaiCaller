import { defineConfig, normalizePath } from 'vite'
import vue from '@vitejs/plugin-vue'
import { readFileSync } from 'node:fs'
import { extname, resolve } from 'node:path'
import { buildContent, compileContent } from './tools/build.mjs'
import { stream } from './tools/stream.mjs'
import { localAudio } from './tools/local-audio.mjs'

const types = { '.webp': 'image/webp', '.svg': 'image/svg+xml', '.wav': 'audio/wav' }

function configureServer(server) {
  let content = compileContent({ dev: true })
  const inputs = ['source', 'assets'].map(dir => normalizePath(resolve(dir)))
  server.watcher.add(inputs)
  const dirty = new Set()
  let rebuild
  server.watcher.on('all', (_, path) => {
    const file = normalizePath(path)
    if (!inputs.some(dir => file.startsWith(dir + '/'))) return
    const tracks = inputs[0] + '/tracks/'
    if (file.startsWith(tracks)) dirty.add(file.slice(tracks.length).split('/')[0])
    clearTimeout(rebuild)
    rebuild = setTimeout(() => {
      try {
        content = compileContent({ dev: true, previous: content, dirty })
        // Keep pending edits across failed builds until the next successful save.
        dirty.clear()
        server.ws.send({ type: 'full-reload' })
      } catch (error) {
        server.config.logger.error(String(error))
      }
    }, 200)
  })
  server.httpServer?.once('close', () => clearTimeout(rebuild))

  server.middlewares.use(localAudio(() => content.tracks))
  server.middlewares.use((req, res, next) => {
    if (!/^\/(data|assets)\//.test(req.url)) return next()
    if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end()
    let path
    try {
      path = decodeURIComponent(req.url.split('?')[0].slice(1))
    } catch {
      return res.writeHead(400).end()
    }
    const match = /^data\/(catalog|pjsk-\d+)\.json$/.exec(path)
    if (match && content.data.has(match[1])) {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
      return res.end(JSON.stringify(content.data.get(match[1])))
    }
    if (!content.assets.has(path)) return res.writeHead(404).end()
    return stream(req, res, resolve(path), types[extname(path)])
  })
}

function configurePreviewServer(server) {
  const { tracks } = JSON.parse(readFileSync('source/site.json', 'utf8'))
  server.middlewares.use(localAudio(() => tracks))
}

export default defineConfig(({ command }) => {
  const build = command === 'build'
  if (build) buildContent()
  return {
    root: 'src',
    base: './',
    publicDir: build ? '../.generated' : false,
    plugins: [
      vue({ template: { transformAssetUrls: false } }),
      { name: 'sekaicaller-content', configureServer, configurePreviewServer },
    ],
    server: {
      host: '127.0.0.1',
      port: 4174,
      fs: { allow: ['src', 'node_modules'].map(dir => resolve(dir)) },
    },
    preview: { host: '127.0.0.1', port: 4184 },
    build: { outDir: '../dist', emptyOutDir: true, target: 'es2022' },
  }
})
