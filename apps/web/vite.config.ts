import { readFileSync } from 'node:fs'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vite'

// Development gets the same security policy as production.
const headers = readFileSync(new URL('./public/_headers', import.meta.url), 'utf8')
const policy = headers.match(/Content-Security-Policy: (.+)/)![1]!

export default defineConfig({
  plugins: [svelte()],
  optimizeDeps: { include: ['foliate-js/view.js'] }, // Otherwise the page reloads when the first book is opened.
  server: {
    port: 5173,
    headers: { 'Content-Security-Policy': policy },
    proxy: { '/api': 'http://localhost:8787', '/share': 'http://localhost:8787' },
  },
})
