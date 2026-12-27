import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import type { TextContent } from "pdfjs-dist/types/src/display/api";
import type { Worker } from "tesseract.js";
import workerPath from "tesseract.js/dist/worker.min.js?url";
import type { Opened } from "../opened";
import { toTextContent } from "./recognized";
import { Turns } from "./turns";

/** Each needs its data in `engines.ts`. Always both, which is as accurate as knowing the right one. */
const languages = ["eng", "tur"];
/** In pixels: A4 at 300 dots per inch. With less it makes more mistakes. */
const longestSide = 3500;
/** The engine takes about 250 MB of memory, so it goes away when there's nothing to read. */
const idle = 20_000;

/** Longer than any page or download takes, unless something is stuck. */
const patience = 120_000;

/** Reading can't go on, for this page and the others. */
export class EngineError extends Error {}

/**
 * Tesseract, which is WebAssembly in a web worker. Its files load with the first scanned page.
 * On its own it never says that a download failed or that the worker crashed.
 */
class Engine {
  #thread?: globalThis.Worker;
  #fail!: (reason: unknown) => void;
  readonly #failed = new Promise<never>((_, reject) => (this.#fail = reject));
  readonly #ready: Promise<Worker>;

  constructor() {
    this.#failed.catch(() => {});
    this.#ready = this.#start();
    this.#ready.catch(() => {});
  }

  async #start() {
    const { createWorker, OEM, PSM } = await import("tesseract.js");
    // It only hands over the worker once everything loaded, so there'd be no way to end a stuck one.
    const Plain = globalThis.Worker;
    const keep = (thread: globalThis.Worker) => (this.#thread = thread);
    globalThis.Worker = class extends Plain {
      constructor(...options: ConstructorParameters<typeof Plain>) {
        super(...options);
        keep(this);
      }
    };
    let starting;
    try {
      starting = createWorker(languages, OEM.LSTM_ONLY, {
        workerPath,
        workerBlobURL: false,
        corePath: `${ENGINES}/tesseract`,
        langPath: `${ENGINES}/tesseract`,
        // The service worker keeps them.
        cacheMethod: "none",
        errorHandler: (error: unknown) => this.#fail(error),
      });
    } finally {
      globalThis.Worker = Plain;
    }
    const worker = await starting;
    await worker.setParameters({
      // Finds columns. Otherwise a line would run through all of them.
      tessedit_pageseg_mode: PSM.AUTO,
      // Compares ink with the paper around it. Otherwise it reads letters in the paper's grain.
      thresholding_method: "2",
      // Otherwise it guesses, and says so in the console for every page.
      user_defined_dpi: "300",
    } as Parameters<Worker["setParameters"]>[0]);
    return worker;
  }

  async #inTime<Value>(work: Promise<Value>) {
    const timer = setTimeout(() => this.#fail(new Error("Took too long")), patience);
    try {
      return await Promise.race([work, this.#failed]);
    } catch (cause) {
      this.end();
      throw new EngineError("Can't recognize text", { cause });
    } finally {
      clearTimeout(timer);
    }
  }

  start = () => this.#inTime(this.#ready);
  read = (picture: HTMLCanvasElement) =>
    this.#inTime(this.#ready.then((worker) => worker.recognize(picture, {}, { blocks: true, text: false })));

  end() {
    this.#fail(new Error("Ended"));
    this.#thread?.terminate();
  }
}

const hasText = ({ items }: Pick<TextContent, "items">) =>
  items.some((item) => "str" in item && item.str.trim());

/**
 * Reads the text of scanned pages, which are only pictures. pdf.js gets it as if it was in the
 * file, so it can be selected and copied like any other. pdf.js draws a page without waiting for
 * its text, so a page is always there first.
 */
export class Scans {
  readonly #turns: Turns<TextContent>;
  readonly #stop = new AbortController();
  #engine?: Engine;
  #idle?: ReturnType<typeof setTimeout>;
  readonly #known = new Map<number, TextContent>();

  constructor(
    private readonly document: PDFDocumentProxy,
    private readonly opened: Opened,
    onReading: (page?: number) => void,
  ) {
    this.#turns = new Turns((page) => this.#read(page), (page) => {
      onReading(page);
      clearTimeout(this.#idle);
      if (!page) this.#idle = setTimeout(() => this.#endEngine(), idle);
    });
    const getPage = document.getPage.bind(document);
    const pages = new Map<number, Promise<PDFPageProxy>>();
    document.getPage = (number) => {
      const page = pages.get(number) ?? getPage(number).then((page) => this.#withText(page));
      pages.set(number, page);
      return page;
    };
  }

  at(page: number) {
    this.#turns.at(page);
  }

  stop() {
    this.#stop.abort();
    this.#turns.stop();
    this.#endEngine();
  }

  /** The text of a page if it's known without reading its picture. */
  async textOf(number: number) {
    const page = await this.document.getPage(number);
    const text = await page.getTextContent();
    return hasText(text) ? text : this.#saved(number);
  }

  /** Reads the picture of any page, for a search. */
  read(page: number, signal: AbortSignal) {
    return this.#turns.want(page, signal, true);
  }

  /** What draws the text of a page gets the recognized text if the file has none. */
  #withText(page: PDFPageProxy) {
    const streamOf = page.streamTextContent.bind(page);
    page.streamTextContent = (params) => {
      const stream: ReadableStream<TextContent> = streamOf(params);
      // Only pdf.js's text layer asks for this. Others get what the file says.
      if (!params?.includeMarkedContent) return stream;
      const reader = stream.getReader();
      const hidden = new AbortController();
      let found = false;
      return new ReadableStream<TextContent>({
        pull: async (output) => {
          const { value, done } = await reader.read();
          if (!done) {
            found ||= hasText(value);
            return output.enqueue(value);
          }
          if (!found) {
            const text =
              (await this.#saved(page.pageNumber)) ??
              (await this.#turns.want(page.pageNumber, hidden.signal));
            if (hidden.signal.aborted) return;
            output.enqueue(text);
          }
          output.close();
        },
        cancel(reason) {
          hidden.abort();
          return reader.cancel(reason);
        },
      });
    };
    return page;
  }

  async #saved(page: number) {
    const known = this.#known.get(page);
    if (known) return known;
    const saved = await this.opened.pageText(page);
    if (!saved) return;
    const text: TextContent = JSON.parse(saved);
    this.#known.set(page, text);
    return text;
  }

  async #read(number: number): Promise<TextContent> {
    // First, because without it there's no use in drawing the page.
    const engine = (this.#engine ??= new Engine());
    const page = await this.document.getPage(number);
    const canvas = document.createElement("canvas");
    try {
      await engine.start();
      this.#stop.signal.throwIfAborted();
      const { width, height } = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: longestSide / Math.max(width, height) });
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await page.render({ canvas, viewport }).promise;
      // The picture may be blank then.
      this.#stop.signal.throwIfAborted();
      const { data } = await engine.read(canvas);
      this.#stop.signal.throwIfAborted();
      const text = toTextContent(data.blocks ?? [], viewport);
      this.#known.set(number, text);
      // Without room for it, it's read again next time.
      await this.opened.keepPageText(number, JSON.stringify(text)).catch(() => {});
      return text;
    } catch (error) {
      this.#endEngine();
      throw error;
    } finally {
      // Frees their memory right away. pdf.js keeps the pictures of a page it's still drawing.
      canvas.width = canvas.height = 0;
      page.cleanup();
    }
  }

  #endEngine() {
    clearTimeout(this.#idle);
    this.#engine?.end();
    this.#engine = undefined;
  }
}
