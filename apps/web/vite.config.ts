import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const api = process.env.API_URL ?? 'http://127.0.0.1:3000'
export default defineConfig({
  plugins: [react(), {
    name: 'offline-shell',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const assets = ['/favicon.svg', ...Object.keys(bundle)
        .filter(name => name === 'index.html' || name.startsWith('assets/'))
        .map(name => '/' + name)]
      const worker = readFileSync(new URL('./offline.js', import.meta.url), 'utf8')
      const hash = createHash('sha256').update(worker).update(JSON.stringify(assets))
      hash.update(readFileSync(new URL('./public/favicon.svg', import.meta.url)))
      const html = bundle['index.html']
      if (html?.type !== 'asset') throw new Error('Missing offline entry point')
      hash.update(html.source)
      const source = `const BUILD = "${hash.digest('hex')}", ASSETS = ${JSON.stringify(assets)}\n${worker}`
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }],
  resolve: { tsconfigPaths: true },
  server: { proxy: { '/auth': api, '/sync': api, '/health': api, '/ready': api } },
})
