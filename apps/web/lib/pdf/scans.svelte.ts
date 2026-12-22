import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist'
import type { TextContent } from 'pdfjs-dist/types/src/display/api'
import { createWorker, PSM, type Worker } from 'tesseract.js'
import workerPath from 'tesseract.js/dist/worker.min.js?url'
import { toTextContent } from './recognized-text'

const LANGUAGES = ['eng', 'tur'] // Each needs its data copied in vite.config.ts.
const LONGEST_SIDE = 3500 // In pixels: A4 at 300 dots per inch. With less it makes more mistakes.

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Starts Tesseract, which is WebAssembly in a web worker. */
async function startEngine() {
  const engine = await createWorker(LANGUAGES, undefined, {
    workerPath,
    workerBlobURL: false,
    corePath: '/tesseract',
    langPath: '/tesseract',
  })
  await engine.setParameters({
    tessedit_pageseg_mode: PSM.AUTO, // Finds columns. Otherwise a line would run through all of them.
    thresholding_method: '2', // Compares ink with the paper around it. Otherwise it reads letters in the paper's grain.
  })
  return engine
}

/**
 * Reads the text of scanned pages, which are only pictures. pdf.js gets it as if it was in the file, so selecting,
 * copying and searching work as on any other page.
 */
export class Scans {
  /** The number of the page it's reading now. */
  reading = $state<number | null>(null)

  readonly #texts = new Map<number, Promise<TextContent>>()
  #waiting: { page: PDFPageProxy; done: (text: TextContent) => void; failed: (reason: unknown) => void }[] = []
  #stopped = false

  /** `currentPage` is the one the user is at. The pages closest to it are read first. */
  constructor(
    private readonly fileId: string,
    private readonly currentPage: () => number,
  ) {}

  /** Makes the pages of a document that have no text give the text in their picture. */
  attach(document: PDFDocumentProxy) {
    const getPage = document.getPage.bind(document)
    const pages = new Map<number, Promise<PDFPageProxy>>()
    document.getPage = (number) => {
      if (!pages.has(number)) pages.set(number, getPage(number).then((page) => this.#withText(page)))
      return pages.get(number)!
    }
  }

  /** The page it's reading gets finished, because its text is worth keeping. */
  stop() {
    this.#stopped = true
    this.#waiting = []
  }

  #withText(page: PDFPageProxy) {
    const textOf = page.streamTextContent.bind(page)
    page.streamTextContent = (options) => {
      let hasText = false
      const orRecognized = new TransformStream<TextContent, TextContent>({
        transform: (part, output) => {
          hasText ||= part.items.some((item) => 'str' in item && item.str.trim())
          output.enqueue(part)
        },
        flush: async (output) => {
          if (!hasText) output.enqueue(await this.#recognize(page))
        },
      })
      return textOf(options).pipeThrough(orRecognized)
    }
    return page
  }

  /** Every page is read once, and its text is kept in the browser for the next time. */
  #recognize(page: PDFPageProxy) {
    const number = page.pageNumber
    if (!this.#texts.has(number)) this.#texts.set(number, this.#savedOrRead(page))
    return this.#texts.get(number)!
  }

  async #savedOrRead(page: PDFPageProxy) {
    const saved = await caches.open('scans')
    const key = `/scans/${this.fileId}/${page.pageNumber}`
    const known = await saved.match(key)
    if (known) return known.json() as Promise<TextContent>

    const text = await new Promise<TextContent>((done, failed) => {
      this.#waiting.push({ page, done, failed })
      this.#readWaiting()
    })
    saved.put(key, Response.json(text)).catch(console.error) // Without room for it, it's read again next time.
    return text
  }

  /** The engine takes about 250 MB of memory, so it only exists while there's something to read. */
  async #readWaiting() {
    if (this.reading || this.#stopped) return
    const engine = startEngine()
    const distance = ({ page }: { page: PDFPageProxy }) => Math.abs(page.pageNumber - this.currentPage())
    while (this.#waiting.length) {
      const { page, done, failed } = this.#waiting.sort((a, b) => distance(b) - distance(a)).pop()!
      this.reading = page.pageNumber
      await this.#read(page, engine).then(done, (reason) => this.#stopped || failed(reason))
      if (!this.#waiting.length) await pause(100) // A search asks for the next page once it has this one.
    }
    this.reading = null
    engine.then((engine) => engine.terminate()).catch(() => {}) // It never started.
  }

  async #read(page: PDFPageProxy, engine: Promise<Worker>) {
    const { width, height } = page.getViewport({ scale: 1 })
    const viewport = page.getViewport({ scale: LONGEST_SIDE / Math.max(width, height) })
    const canvas = document.createElement('canvas')
    canvas.width = viewport.width
    canvas.height = viewport.height
    await page.render({ canvas, viewport }).promise
    if (this.#stopped) throw new Error('The file was closed') // The picture may be blank then.

    const { data } = await (await engine).recognize(canvas, {}, { blocks: true, text: false })
    canvas.width = canvas.height = 0 // Frees its memory right away.
    return toTextContent(data.blocks ?? [], viewport)
  }
}
