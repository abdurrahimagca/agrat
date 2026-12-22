// The "legacy" build also works in browsers that are a year or two old.
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import worker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'
import {
  EventBus,
  FindState,
  LinkTarget,
  PDFFindController,
  PDFLinkService,
  PDFViewer,
  RenderingStates,
  ScrollMode,
  SpreadMode,
} from 'pdfjs-dist/legacy/web/pdf_viewer.mjs'
import 'pdfjs-dist/legacy/web/pdf_viewer.css'
import { contentUrl, type Item } from '../api'
import { outlineOf, type Heading } from './outline'
import { Scans } from './scans.svelte'

pdfjs.GlobalWorkerOptions.workerSrc = worker

const CHUNK = 2 ** 19 // How much is downloaded at once. Smaller pieces mean more round trips.
const LARGEST_PAGE = 2 ** 24 // In pixels. Zoomed in further than this, only the visible part gets sharp.

export type Fit = 'page-width' | 'page-fit'

const dataUrl = (folder: string) => new URL(`/pdfjs/${folder}/`, location.origin).href

/**
 * An open PDF, on top of pdf.js's own viewer. That one draws only the pages in view, forgets the ones far away, and
 * loads only the parts of the file it needs. This has its state as Svelte state.
 */
export class Pdf {
  page = $state(1)
  pageCount = $state(0)
  zoom = $state(1)
  /** What the pages are fitted to, until they're zoomed. */
  fitted = $state<Fit | null>(null)
  outline = $state.raw<Heading[]>([])
  matches = $state.raw({ current: 0, total: 0 })
  /** Whether a search is still looking for its first match. */
  searching = $state(false)
  /** Set while the file waits for its password. */
  password = $state<'needed' | 'wrong' | null>(null)

  readonly scans: Scans

  readonly #events = new EventBus()
  readonly #links = new PDFLinkService({ eventBus: this.#events, externalLinkTarget: LinkTarget.BLANK })
  readonly #finder = new PDFFindController({ eventBus: this.#events, linkService: this.#links })
  readonly #viewer: PDFViewer
  readonly #loading: pdfjs.PDFDocumentLoadingTask
  readonly #closed = new AbortController()
  #unlock?: (password: string) => void

  constructor(
    private readonly container: HTMLDivElement,
    file: Item,
  ) {
    this.scans = new Scans(file.id, { currentPage: () => this.page, isDrawing: () => this.#isDrawing() })
    this.#viewer = new PDFViewer({
      container,
      eventBus: this.#events,
      linkService: this.#links,
      findController: this.#finder,
      annotationMode: pdfjs.AnnotationMode.ENABLE,
      maxCanvasPixels: LARGEST_PAGE,
      removePageBorders: matchMedia('(max-width: 800px)').matches, // Small screens need all the width.
    })
    this.#links.setViewer(this.#viewer)

    this.#loading = pdfjs.getDocument({
      url: contentUrl(file.id),
      rangeChunkSize: CHUNK,
      disableAutoFetch: true,
      disableStream: true, // Otherwise it downloads everything anyway.
      cMapUrl: dataUrl('cmaps'),
      standardFontDataUrl: dataUrl('standard_fonts'),
      wasmUrl: dataUrl('wasm'),
      iccUrl: dataUrl('iccs'),
    })
    this.#loading.onPassword = (unlock: (password: string) => void, reason: number) => {
      this.#unlock = unlock
      this.password = reason === pdfjs.PasswordResponses.INCORRECT_PASSWORD ? 'wrong' : 'needed'
    }

    this.#events.on('pagechanging', ({ pageNumber }: { pageNumber: number }) => (this.page = pageNumber))
    this.#events.on('scalechanging', ({ scale, presetValue }: { scale: number; presetValue?: string }) => {
      this.zoom = scale
      this.fitted = presetValue === 'page-width' || presetValue === 'page-fit' ? presetValue : null
    })
    for (const event of ['updatefindmatchescount', 'updatefindcontrolstate']) {
      this.#events.on(event, (e: { matchesCount: Pdf['matches'] }) => (this.matches = e.matchesCount))
    }
    this.#events.on('updatefindcontrolstate', (e: { state: number }) => (this.searching = e.state === FindState.PENDING))
    for (const event of ['pagerender', 'pagerendered', 'pagechanging', 'updateviewarea', 'scalechanging']) {
      this.#events.on(event, () => this.scans.disturb())
    }
    this.#listenForZoom()
  }

  /** Opens the file at the given place. Calls onmove with every new one. */
  async open(place: string | null, onmove: (place: string) => void) {
    const document = await this.#loading.promise
    this.scans.attach(document)
    const ready = new Promise((resolve) => this.#events.on('pagesinit', resolve, { once: true }))
    this.#viewer.setDocument(document)
    this.#links.setDocument(document)
    this.#finder.setDocument(document)
    await ready
    this.pageCount = document.numPages
    this.#viewer.currentScaleValue = 'auto'
    if (place) this.#links.setHash(place)
    this.#events.on('updateviewarea', ({ location }: { location: { pdfOpenParams: string } }) =>
      onmove(location.pdfOpenParams.slice(1)),
    )
    outlineOf(document).then((outline) => (this.outline = outline))
  }

  close() {
    this.#closed.abort()
    this.scans.stop()
    this.#viewer.cleanup()
    this.#loading.destroy()
  }

  unlock(password: string) {
    this.password = null
    this.#unlock?.(password)
  }

  goToPage(page: number) {
    this.#viewer.currentPageNumber = Math.min(this.pageCount, Math.max(1, page))
  }

  goToHeading = ({ dest }: Heading) => dest && this.#links.goToDestination(dest)

  next = () => this.#viewer.nextPage()
  previous = () => this.#viewer.previousPage()

  setLayout(inPages: boolean, inPairs: boolean) {
    const scrollMode = inPages ? ScrollMode.PAGE : ScrollMode.VERTICAL
    const spreadMode = inPairs ? SpreadMode.ODD : SpreadMode.NONE
    const isSame = this.#viewer.scrollMode === scrollMode && this.#viewer.spreadMode === spreadMode
    if (isSame) return
    this.#viewer.scrollMode = scrollMode
    this.#viewer.spreadMode = spreadMode
    this.fit(inPages ? 'page-fit' : 'auto')
  }

  fit(size: Fit | 'auto') {
    this.#viewer.currentScaleValue = size
  }

  zoomTo = (zoom: number) => (this.#viewer.currentScale = zoom)
  rotate = () => (this.#viewer.pagesRotation = (this.#viewer.pagesRotation + 90) % 360)

  /** Fits the pages again after the window or a panel changed the room there is for them. */
  resize() {
    const size = this.#viewer.currentScaleValue
    if (size && isNaN(Number(size))) this.#viewer.currentScaleValue = size
    this.#viewer.update()
  }

  /** Whether the current page isn't there yet, or one beside it is being drawn. */
  #isDrawing() {
    const stateOf = (page: number) => this.#viewer.getPageView(page - 1)?.renderingState
    const isRunning = (page: number) => stateOf(page) === RenderingStates.RUNNING
    return stateOf(this.page) !== RenderingStates.FINISHED || isRunning(this.page - 1) || isRunning(this.page + 1)
  }

  /** Finds text in the whole file and goes to the first match, or to the next one if it's the same text again. */
  find(query: string, direction: 'next' | 'previous' = 'next', isNew = false) {
    this.scans.searching = true
    this.#events.dispatch('find', {
      type: isNew ? '' : 'again',
      query,
      caseSensitive: false,
      entireWord: false,
      highlightAll: true,
      findPrevious: direction === 'previous',
      matchDiacritics: false,
    })
  }

  stopFinding() {
    this.scans.searching = false
    this.#events.dispatch('findbarclose', {})
    this.matches = { current: 0, total: 0 }
  }

  /** Zooms around the pointer or the fingers. Browsers report a trackpad pinch as the wheel with Ctrl held. */
  #listenForZoom() {
    const { signal } = this.#closed
    let left = 1 // pdf.js rounds to whole percents. What it leaves out counts the next time, or slow pinches do nothing.
    const zoom = (factor: number, origin: [x: number, y: number]) => {
      const before = this.#viewer.currentScale
      this.#viewer.updateScale({ scaleFactor: factor * left, origin, drawingDelay: 300 })
      left = Math.min(1.1, Math.max(0.9, (factor * left * before) / this.#viewer.currentScale))
    }

    this.container.addEventListener(
      'wheel',
      (e) => {
        if (!e.ctrlKey && !e.metaKey) return
        e.preventDefault()
        zoom(Math.exp(-e.deltaY / 200), [e.clientX, e.clientY])
      },
      { passive: false, signal },
    )
    new pdfjs.TouchManager({
      container: this.container,
      onPinching: (origin: [number, number], before: number, now: number) => zoom(now / before, origin),
      signal,
    })
  }
}
