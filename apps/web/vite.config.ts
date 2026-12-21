import { viteStaticCopy } from 'vite-plugin-static-copy'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [svelte(), viteStaticCopy({
    targets: ['cmaps', 'standard_fonts', 'wasm', 'iccs'].map(name => ({
      src: 'node_modules/pdfjs-dist/' + name, dest: 'pdfjs/' + name, rename: { stripBase: true },
    })),
  })],
  base: './',
  build: { rolldownOptions: { input: ['index.html', 'shared-viewer.html'] } },
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:8787', '/share': 'http://localhost:8787' },
  },
})
