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
    // What pdf.js (fonts, image decoders) and Tesseract (the engine, its languages) load when a file needs it.
    viteStaticCopy({
      targets: [
        { src: 'node_modules/pdfjs-dist/{cmaps,standard_fonts,wasm,iccs}/*', dest: 'pdfjs', rename: { stripBase: 2 } },
        { src: 'node_modules/tesseract.js-core/*-lstm.wasm.js', dest: 'tesseract', rename: { stripBase: true } },
        { src: 'node_modules/@tesseract.js-data/*/4.0.0_best_int/*.gz', dest: 'tesseract', rename: { stripBase: true } },
      ],
    }),
  ],
  optimizeDeps: { entries: ['index.html', 'lib/**/*.{svelte,ts}', '!**/*.test.ts'] }, // Otherwise the page reloads when the first file is opened.
  server: {
    port: 5173,
    headers: { 'Content-Security-Policy': policy },
    proxy: { '/api': 'http://localhost:8787', '/share': 'http://localhost:8787' },
  },
})
