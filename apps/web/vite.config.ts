import { readFileSync } from 'node:fs'
import { createHash, randomUUID } from 'node:crypto'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { engines, isEssential } from './engines'

const policy = readFileSync(new URL('./content-security-policy.txt', import.meta.url), 'utf8').trim()
// The development server has scripts inside its page. Only those get to run, not the ones in a book.
const nonce = randomUUID()
const api = process.env.API_URL ?? 'http://127.0.0.1:3000'
export default defineConfig(({ command }) => ({
  html: command === 'serve' ? { cspNonce: nonce } : {},
  plugins: [react(), engines(), {
    name: 'content-security-policy',
    transformIndexHtml: () => [{
      tag: 'meta',
      injectTo: 'head-prepend',
      attrs: {
        'http-equiv': 'Content-Security-Policy',
        content: command === 'serve' ? policy.replace("script-src 'self'", `$& 'nonce-${nonce}'`) : policy,
      },
    }],
  }, {
    name: 'offline-shell',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const assets = ['/favicon.svg', ...Object.keys(bundle)
        .filter(name => name === 'index.html' || name.startsWith('assets/') || isEssential(name))
        .map(name => '/' + name)]
      const later = Object.keys(bundle).filter(name => name.startsWith('engines/') && !isEssential(name)).map(name => '/' + name)
      const worker = readFileSync(new URL('./offline.js', import.meta.url), 'utf8')
      const hash = createHash('sha256').update(worker).update(JSON.stringify([assets, later]))
      hash.update(readFileSync(new URL('./public/favicon.svg', import.meta.url)))
      const html = bundle['index.html']
      if (html?.type !== 'asset') throw new Error('Missing offline entry point')
      hash.update(html.source)
      const source = `const BUILD = "${hash.digest('hex')}", ASSETS = ${JSON.stringify(assets)}, LATER = ${JSON.stringify(later)}\n${worker}`
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }],
  resolve: { tsconfigPaths: true },
  server: { proxy: { '/auth': api, '/sync': api, '/health': api, '/ready': api } },
}))
