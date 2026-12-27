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

/** Tesseract, which is WebAssembly in a web worker. Its files load with the first scanned page. */
async function startEngine() {
  const { createWorker, OEM, PSM } = await import("tesseract.js");
  const engine = await createWorker(languages, OEM.LSTM_ONLY, {
    workerPath,
    workerBlobURL: false,
    corePath: "/tesseract",
    langPath: "/tesseract",
    // The service worker keeps them.
    cacheMethod: "none",
  });
  await engine.setParameters({
    // Finds columns. Otherwise a line would run through all of them.
    tessedit_pageseg_mode: PSM.AUTO,
    // Compares ink with the paper around it. Otherwise it reads letters in the paper's grain.
    thresholding_method: "2",
    // Otherwise it guesses, and says so in the console for every page.
    user_defined_dpi: "300",
  } as Parameters<Worker["setParameters"]>[0]);
  return engine;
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
  #engine?: Promise<Worker>;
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
    const page = await this.document.getPage(number);
    const { width, height } = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: longestSide / Math.max(width, height) });
    const canvas = document.createElement("canvas");
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    try {
      await page.render({ canvas, viewport }).promise;
      // The picture may be blank then.
      this.#stop.signal.throwIfAborted();
      this.#engine ??= startEngine();
      const engine = await this.#engine;
      const { data } = await engine.recognize(canvas, {}, { blocks: true, text: false });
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
      // Frees its memory right away.
      canvas.width = canvas.height = 0;
    }
  }

  #endEngine() {
    clearTimeout(this.#idle);
    // It may have never started.
    this.#engine?.then((engine) => engine.terminate()).catch(() => {});
    this.#engine = undefined;
  }
}
