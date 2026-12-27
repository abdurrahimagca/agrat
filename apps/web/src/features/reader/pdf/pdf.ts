// The "legacy" build also works in browsers that are a year or two old.
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import worker from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import {
  EventBus,
  LinkTarget,
  PDFLinkService,
  PDFViewer,
  ScrollMode,
  SpreadMode,
} from "pdfjs-dist/legacy/web/pdf_viewer.mjs";
import { createStore } from "zustand/vanilla";
import type { TextContent } from "pdfjs-dist/types/src/display/api";
import { excerpt, findIn } from "../find";
import type { Opened } from "../opened";
import type { Found } from "../Search";
import { type Layout, useReaderSettings } from "../settings";
import { markFound } from "./marks";
import { type Heading, outlineOf } from "./outline";
import { EngineError, Scans } from "./scans";

pdfjs.GlobalWorkerOptions.workerSrc = worker;

/** In pixels. Zoomed in further than this, only the visible part gets sharp. */
const largestPage = 2 ** 24;
const folder = (name: string) => `${location.origin}${ENGINES}/pdfjs/${name}/`;

export type Fit = "page-width" | "page-fit";
type State = {
  page: number;
  /** 0 until it's open. */
  pages: number;
  zoom: number;
  /** What the pages are fitted to, until they're zoomed. */
  fit?: Fit;
  outline: Heading[];
  /** Set while the file waits for its password. */
  password?: "needed" | "wrong";
  /** The scanned page whose text is being read. */
  reading?: number;
};

export const initial: State = { page: 1, pages: 0, zoom: 1, outline: [] };

const stringOf = ({ items }: TextContent) =>
  items
    .map((item) => ("str" in item ? item.str + (item.hasEOL ? " " : "") : ""))
    .join("");

/**
 * An open PDF, on top of pdf.js's own viewer. That one draws only the pages in view and forgets
 * the ones far away.
 */
export class Pdf {
  readonly state = createStore<State>(() => initial);
  get #now() {
    return this.state.getState();
  }
  readonly #events = new EventBus();
  readonly #links = new PDFLinkService({
    eventBus: this.#events,
    externalLinkTarget: LinkTarget.BLANK,
  });
  readonly #viewer: PDFViewer;
  readonly #closed = new AbortController();
  #loading?: pdfjs.PDFDocumentLoadingTask;
  #scans?: Scans;
  #unlock?: (password: string) => void;
  #found: { query: string; chosen?: { page: number; nth: number } } = { query: "" };
  /** Whether the chosen match still has to be scrolled to. */
  #seeking = false;

  constructor(private readonly container: HTMLDivElement) {
    const options = {
      container,
      eventBus: this.#events,
      linkService: this.#links,
      annotationMode: pdfjs.AnnotationMode.ENABLE,
      maxCanvasPixels: largestPage,
      removePageBorders: true,
      // Missing in its types. Otherwise its listeners would stay.
      abortSignal: this.#closed.signal,
    };
    this.#viewer = new PDFViewer(options);
    this.#links.setViewer(this.#viewer);
    this.#events.on("pagechanging", ({ pageNumber }: { pageNumber: number }) =>
      this.state.setState({ page: pageNumber }),
    );
    this.#events.on(
      "scalechanging",
      ({ scale, presetValue }: { scale: number; presetValue?: string }) => {
        const fit = presetValue === "page-width" || presetValue === "page-fit";
        this.state.setState({ zoom: scale, fit: fit ? (presetValue as Fit) : undefined });
      },
    );
    this.#events.on("textlayerrendered", () => this.#mark());
    this.#listenForZoom();
  }

  /** Opens the file where reading stopped. */
  async open(opened: Opened) {
    const data = new Uint8Array(await opened.blob.arrayBuffer());
    if (this.#closed.signal.aborted) return;
    this.#loading = pdfjs.getDocument({
      data,
      cMapUrl: folder("cmaps"),
      standardFontDataUrl: folder("standard_fonts"),
      wasmUrl: folder("wasm"),
      iccUrl: folder("iccs"),
    });
    this.#loading.onPassword = (unlock: (password: string) => void, reason: number) => {
      this.#unlock = unlock;
      const wrong = reason === pdfjs.PasswordResponses.INCORRECT_PASSWORD;
      this.state.setState({ password: wrong ? "wrong" : "needed" });
    };
    const document = await this.#loading.promise;
    if (this.#closed.signal.aborted) return;
    this.#scans = new Scans(document, opened, (reading) => this.state.setState({ reading }));
    // The viewer would wait forever for a damaged one.
    await document.getPage(1);
    if (this.#closed.signal.aborted) return;
    const ready = new Promise((resolve) =>
      this.#events.on("pagesinit", resolve, { once: true }),
    );
    this.#viewer.setDocument(document);
    this.#links.setDocument(document);
    await ready;
    this.#viewer.currentScaleValue = "page-fit";
    this.state.setState({ pages: document.numPages, password: undefined });
    this.#setLayout(useReaderSettings.getState().layout);
    const unsubscribe = useReaderSettings.subscribe(({ layout }, before) => {
      if (layout !== before.layout) this.#setLayout(layout);
    });
    this.#closed.signal.addEventListener("abort", unsubscribe);
    if (opened.place) this.#links.setHash(opened.place);
    let kept = opened.place;
    let keeping: ReturnType<typeof setTimeout>;
    const keep = () => {
      clearTimeout(keeping);
      const place = this.#place;
      if (!place || place === kept) return;
      kept = place;
      void opened.keepPlace(place).catch(() => {});
    };
    this.#events.on(
      "updateviewarea",
      ({ location }: { location: { pdfOpenParams: string; pageNumber: number } }) => {
        this.#place = location.pdfOpenParams.slice(1);
        clearTimeout(keeping);
        keeping = setTimeout(keep, 500);
        this.#scans?.at(this.#viewer.currentPageNumber);
      },
    );
    this.keep = keep;
    void outlineOf(document).then(
      (outline) => this.state.setState({ outline }),
      // It's damaged, and the pages are fine without it.
      () => {},
    );
  }
  #place?: string;
  /** Remembers the place now instead of in a moment. */
  keep = () => {};

  close() {
    this.keep();
    this.#scans?.stop();
    markFound(this.container, "");
    // Before its listeners go. pdf.js itself holds on to pages that aren't taken down.
    if (this.#viewer.pdfDocument) this.#viewer.setDocument(null as unknown as pdfjs.PDFDocumentProxy);
    this.#closed.abort();
    void this.#loading?.destroy();
  }

  unlock(password: string) {
    this.state.setState({ password: undefined });
    this.#unlock?.(password);
  }

  goTo(page: number) {
    this.#viewer.currentPageNumber = Math.min(this.#now.pages, Math.max(1, page));
  }
  goToHeading({ destination }: Heading) {
    if (destination) void this.#links.goToDestination(destination);
  }
  turn(by: 1 | -1) {
    if (by > 0) this.#viewer.nextPage();
    else this.#viewer.previousPage();
  }

  /** In pages or as one long scroll. */
  #setLayout(layout: Layout) {
    const scroll = layout === "scroll" ? ScrollMode.VERTICAL : ScrollMode.PAGE;
    const spread = layout === "two" ? SpreadMode.ODD : SpreadMode.NONE;
    if (this.#viewer.scrollMode !== scroll) this.#viewer.scrollMode = scroll;
    if (this.#viewer.spreadMode !== spread) this.#viewer.spreadMode = spread;
    this.resize();
  }

  fit(fit: Fit) {
    this.#viewer.currentScaleValue = fit;
  }
  zoom(by: number) {
    this.#viewer.currentScale = Math.min(10, Math.max(0.1, this.#now.zoom * by));
  }
  rotate() {
    this.#viewer.pagesRotation = (this.#viewer.pagesRotation + 90) % 360;
  }
  /** Fits the pages again after the room for them changed. */
  resize() {
    if (!this.#now.pages) return;
    if (this.#now.fit) this.fit(this.#now.fit);
    this.#viewer.update();
  }

  /**
   * Finds text in the whole file. Scanned pages nobody has read yet come last, one by one.
   * `onLeft` hears how many there are, and how many couldn't be read.
   */
  async search(
    query: string,
    signal: AbortSignal,
    onFound: (found: Found[]) => void,
    onLeft: (pages: number, unread: number) => void,
  ) {
    const scans = this.#scans!;
    this.#found = { query };
    this.#mark();
    const report = (page: number, content: TextContent) => {
      const text = stringOf(content);
      const matches = findIn(text, query);
      if (!matches.length || signal.aborted) return;
      onFound(
        matches.map((match, nth) => ({
          id: `${page} ${nth}`,
          order: page + nth / 1e6,
          place: String(page),
          ...excerpt(text, match),
          open: () => this.#show(page, nth),
        })),
      );
    };
    const scanned: number[] = [];
    for (let page = 1; page <= this.#now.pages; page++) {
      const text = await scans.textOf(page);
      if (signal.aborted) return;
      if (text) report(page, text);
      else scanned.push(page);
    }
    let left = scanned.length;
    let unread = 0;
    onLeft(left, unread);
    const stop = new AbortController();
    signal.addEventListener("abort", () => stop.abort());
    await new Promise<void>((resolve) => {
      if (!left) resolve();
      for (const page of scanned)
        void scans
          .read(page, stop.signal)
          .then(
            (text) => {
              left--;
              report(page, text);
            },
            (error) => {
              // Without the engine the others can't be read either.
              const lost = error instanceof EngineError ? left : 1;
              left -= lost;
              unread += lost;
              if (!left) stop.abort();
            },
          )
          .then(() => {
            if (signal.aborted) return;
            onLeft(left, unread);
            if (!left) resolve();
          });
    });
  }

  stopSearch() {
    this.#found = { query: "" };
    this.#seeking = false;
    this.#mark();
  }

  #show(page: number, nth: number) {
    this.#found.chosen = { page, nth };
    this.#seeking = true;
    if (page !== this.#now.page) this.goTo(page);
    this.#mark();
  }

  #mark() {
    const range = markFound(this.container, this.#found.query, this.#found.chosen);
    if (!range || !this.#seeking) return;
    this.#seeking = false;
    const { top, bottom } = range.getBoundingClientRect();
    const area = this.container.getBoundingClientRect();
    if (top < area.top || bottom > area.bottom)
      this.container.scrollBy(0, (top + bottom - area.top - area.bottom) / 2);
  }

  /** Zooms around the pointer or the fingers. Browsers report a trackpad pinch as the wheel with Ctrl held. */
  #listenForZoom() {
    const { signal } = this.#closed;
    // pdf.js rounds to whole percents. What it leaves out counts the next time, or slow pinches do nothing.
    let left = 1;
    const zoom = (factor: number, origin: [number, number]) => {
      if (!this.#now.pages) return;
      const before = this.#viewer.currentScale;
      this.#viewer.updateScale({ scaleFactor: factor * left, origin, drawingDelay: 300 });
      const got = this.#viewer.currentScale / before;
      left = Math.min(1.1, Math.max(0.9, (factor * left) / got));
    };
    this.container.addEventListener(
      "wheel",
      (event) => {
        if (!event.ctrlKey && !event.metaKey) return;
        event.preventDefault();
        zoom(Math.exp(-event.deltaY / 200), [event.clientX, event.clientY]);
      },
      { passive: false, signal },
    );
    new pdfjs.TouchManager({
      container: this.container,
      onPinching: (origin: [number, number], before: number, now: number) =>
        zoom(now / before, origin),
      signal,
    });
  }
}
