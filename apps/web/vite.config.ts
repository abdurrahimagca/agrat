import { readFileSync } from 'node:fs'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vite'
import { viteStaticCopy } from 'vite-plugin-static-copy'

// Development gets the same security policy as production.
const headers = readFileSync(new URL('./public/_headers', import.meta.url), 'utf8')
const policy = headers.match(/Content-Security-Policy: (.+)/)![1]!

export default defineConfig({
  plugins: [
    svelte(),
    // Fonts, character maps and image decoders that pdf.js loads when a file needs them.
    viteStaticCopy({
      targets: [{ src: 'node_modules/pdfjs-dist/{cmaps,standard_fonts,wasm,iccs}/*', dest: 'pdfjs', rename: { stripBase: 2 } }],
    }),
  ],
  optimizeDeps: { include: ['foliate-js/view.js'] }, // Otherwise the page reloads when the first book is opened.
  server: {
    port: 5173,
    headers: { 'Content-Security-Policy': policy },
    proxy: { '/api': 'http://localhost:8787', '/share': 'http://localhost:8787' },
  },
})
