import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [svelte()],
  base: './',
  build: { rolldownOptions: { input: ['index.html', 'shared-viewer.html'] } },
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:8787', '/share': 'http://localhost:8787' },
  },
})
