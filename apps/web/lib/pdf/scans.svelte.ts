import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist'
import type { TextContent } from 'pdfjs-dist/types/src/display/api'
import { RenderingCancelledException, type RenderTask } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { createWorker, PSM, type Worker } from 'tesseract.js'
import workerPath from 'tesseract.js/dist/worker.min.js?url'
import { toTextContent } from './recognized-text'

const LANGUAGES = ['eng', 'tur'] // Each needs its data copied in vite.config.ts.
const LONGEST_SIDE = 3500 // In pixels: A4 at 300 dots per inch. With less it makes more mistakes.

const STILL = 1000 // How long the reader has to stay in one place, in milliseconds.
const NEARBY = 2 // How many pages from the current one are worth reading before anyone asks for them.

type Waiting = { page: PDFPageProxy; done: (text: TextContent) => void; failed: (reason: unknown) => void }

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
 *
 * Reading is heavy: it downloads the engine and draws the page again, much larger. So showing pages comes first. It
 * starts once the reader has been still for a moment, and only near the current page. A search needs every page, so it
 * doesn't wait.
 */
export class Scans {
  /** The number of the page it's reading now. */
  reading = $state<number | null>(null)

  readonly #texts = new Map<number, Promise<TextContent>>()
  #waiting: Waiting[] = []
  #picture?: RenderTask
  #isStill = false
  #settling?: ReturnType<typeof setTimeout>
  #searching = false
  #stopped = false

  /** `view` knows the page the user is at, and whether pages there are still being drawn. */
  constructor(
    private readonly fileId: string,
    private readonly view: { currentPage: () => number; isDrawing: () => boolean },
  ) {}

  /** The pages moved or changed. Reading waits, and a picture that isn't finished makes room for them. */
  disturb() {
    this.#isStill = false
    if (!this.#searching) this.#picture?.cancel()
    clearTimeout(this.#settling)
    if (this.#stopped) return
    this.#settling = setTimeout(() => {
      if (this.view.isDrawing()) return this.disturb()
      this.#isStill = true
      this.#readWaiting()
    }, STILL)
  }

  /** While something is searched for, every page is read, right away. */
  set searching(searching: boolean) {
    this.#searching = searching
    if (searching) this.#readWaiting()
  }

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
    clearTimeout(this.#settling)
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

  /** Takes the page to read next: the closest one to the user. None if this isn't the moment. */
  #next(): Waiting | undefined {
    const distance = ({ page }: Waiting) => Math.abs(page.pageNumber - this.view.currentPage())
    const [closest] = this.#waiting.toSorted((a, b) => distance(a) - distance(b))
    if (!closest || !(this.#searching || (this.#isStill && distance(closest) <= NEARBY))) return
    this.#waiting = this.#waiting.filter((other) => other !== closest)
    return closest
  }

  /** The engine takes about 250 MB of memory, so it only exists while there's something to read. */
  async #readWaiting() {
    if (this.reading || this.#stopped) return
    let next = this.#next()
    if (!next) return
    const engine = startEngine()
    while (next) {
      const { page, done, failed } = next
      this.reading = page.pageNumber
      try {
        done(await this.#read(page, engine))
      } catch (reason) {
        if (reason instanceof RenderingCancelledException) this.#waiting.push(next)
        else if (!this.#stopped) failed(reason)
      }
      if (!this.#waiting.length) await pause(100) // A search asks for the next page once it has this one.
      next = this.#next()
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
    this.#picture = page.render({ canvas, viewport })
    await this.#picture.promise.finally(() => (this.#picture = undefined))
    if (this.#stopped) throw new Error('The file was closed') // The picture may be blank then.

    const { data } = await (await engine).recognize(canvas, {}, { blocks: true, text: false })
    canvas.width = canvas.height = 0 // Frees its memory right away.
    return toTextContent(data.blocks ?? [], viewport)
  }
}
