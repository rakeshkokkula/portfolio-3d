import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import path from 'node:path'

// dev-only: lets /convert.html save the merged character into public/models
function saveModel() {
  return {
    name: 'save-model',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__save', (req, res) => {
        const name = new URL(req.url, 'http://x').searchParams.get('name') || ''
        // only the converter page on this dev server may save, and only .glb files
        const origin = req.headers.origin || ''
        const sameOrigin = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
        if (req.method !== 'POST' || !sameOrigin || !/^[\w-]+\.glb$/.test(name)) {
          res.statusCode = 403
          return res.end('forbidden')
        }
        const chunks = []
        let size = 0
        req.on('data', (c) => {
          size += c.length
          if (size > 100 * 1024 * 1024) {
            res.statusCode = 413
            res.end('too large')
            req.destroy()
          } else chunks.push(c)
        })
        req.on('end', () => {
          const file = path.resolve('public/models', name)
          fs.writeFileSync(file, Buffer.concat(chunks))
          res.end(JSON.stringify({ ok: true, bytes: fs.statSync(file).size }))
        })
      })
    },
  }
}

export default defineConfig({
  // GitHub Pages serves the site from /portfolio-3d/; the deploy workflow sets BASE_PATH
  base: process.env.BASE_PATH || '/',
  plugins: [react(), saveModel()],
  build: { rollupOptions: { input: { main: 'index.html' } } },
})
