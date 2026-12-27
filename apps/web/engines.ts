import { createReadStream, existsSync, readdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import type { Plugin } from 'vite'

const matcher = join(import.meta.dirname, 'src/features/reader/book/matcher.ts')
const { resolve } = createRequire(import.meta.url)
const folderOf = (name: string) => dirname(resolve(name + '/package.json'))

function filesOf(from: string, to: string, matches = /./) {
  return readdirSync(from).filter(name => matches.test(name)).map((name): [string, string] => [`${to}/${name}`, join(from, name)])
}

/** What pdf.js (fonts, picture formats) and Tesseract (the engine, its languages) load when a file needs it. */
const files = new Map([
  ...['cmaps', 'standard_fonts', 'wasm', 'iccs'].flatMap(name => filesOf(join(folderOf('pdfjs-dist'), name), `pdfjs/${name}`)),
  ...filesOf(folderOf('tesseract.js-core'), 'tesseract', /-lstm\.wasm\.js$/),
  ...['eng', 'tur'].flatMap(language => filesOf(join(folderOf(`@tesseract.js-data/${language}`), '4.0.0_best_int'), 'tesseract', /\.gz$/)),
])

/** Every PDF may need these, so they're there offline from the start. The others stay once they were needed. */
export const isEssential = (name: string) => /^pdfjs\/(standard_fonts|wasm)\//.test(name)

export const engines = (): Plugin => ({
  name: 'reader-engines',
  configureServer(server) {
    server.middlewares.use((request, response, next) => {
      const file = files.get(request.url?.slice(1).split('?')[0] ?? '')
      if (!file || !existsSync(file)) return next()
      if (file.endsWith('.js')) response.setHeader('Content-Type', 'text/javascript')
      if (file.endsWith('.wasm')) response.setHeader('Content-Type', 'application/wasm')
      createReadStream(file).pipe(response)
    })
  },
  // foliate-js brings its own pdf.js for PDF files, which never reach it.
  load(id) {
    if (/foliate-js\/pdf\.js$/.test(id)) return 'export const makePDF = undefined'
    // Its search doesn't take "i" for "ı".
    if (/foliate-js\/search\.js$/.test(id)) return `export { searchMatcher } from ${JSON.stringify(matcher)}`
  },
  generateBundle() {
    for (const [fileName, file] of files) this.emitFile({ type: 'asset', fileName, source: readFileSync(file) })
  },
})
