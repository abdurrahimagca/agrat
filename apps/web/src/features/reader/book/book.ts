import {
  type Book as Content,
  makeBook,
  type Place, type TocItem, type View } from "foliate-js/view.js";
import { createStore } from "zustand/vanilla";
import { listen, type ReaderInput } from "../input";
import type { Opened } from "../opened";
import type { Found } from "../Search";
import { colorsOf, useReaderSettings } from "../settings";
import { clean, followLinks, isPage } from "./clean";
import { bookStyles } from "./styles";
import { hideTaps } from "./taps";

export type Chapter = { label: string; depth: number; href?: string };
type State = {
  open: boolean;
  /** From 0 to 1. */
  progress: number;
  /** Where the open chapter starts. */
  chapter?: string;
  chapters: Chapter[];
  /** Pages with a fixed look, like in a picture book. Fonts and columns don't apply. */
  fixed: boolean;
};

export const initial: State = {
  open: false,
  progress: 0,
  chapters: [],
  fixed: false,
};

const chaptersOf = (items: TocItem[] = [], depth = 0): Chapter[] =>
  items.flatMap(({ label, href, subitems }) => [
    { label: label?.trim() ?? "", depth, href },
    ...chaptersOf(subitems ?? [], depth + 1),
  ]);

function openOutside(address: string) {
  // Otherwise the other site could reach back into this window.
  if (/^(https?|mailto):/i.test(address)) open(address, "_blank", "noopener,noreferrer");
}

/** An open EPUB, on top of foliate-js. */
export class Book {
  readonly state = createStore<State>(() => initial);
  #book?: Content;
  #view?: View;
  #closed = false;
  #scrolls = false;
  #place?: string;
  #unsubscribe = () => {};
  /** Remembers the place now instead of in a moment. */
  keep = () => {};

  constructor(
    private readonly sheet: HTMLElement,
    private readonly area: HTMLElement,
    private readonly input: () => ReaderInput,
  ) {}
  get #now() {
    return this.state.getState();
  }

  async open(opened: Opened) {
    // Other formats open too, by what's in them. This one was checked.
    const start = new Uint8Array(await opened.blob.slice(0, 2).arrayBuffer());
    if (String.fromCharCode(...start) !== "PK") throw new Error("Not an EPUB");
    const book = await makeBook(new File([opened.blob], "book.epub"));
    if (this.#closed) return book.destroy?.();
    this.#book = book;
    // The server's security policy stops scripts too. Without them there's also nothing to load.
    book.transformTarget?.addEventListener("load", (event) => {
      const { detail } = event as CustomEvent<{ isScript: boolean; allow: boolean }>;
      if (detail.isScript) detail.allow = false;
    });
    book.transformTarget?.addEventListener("data", (event) => {
      const { detail } = event as CustomEvent<{ data: unknown; type: string }>;
      detail.data = Promise.resolve(detail.data).then((data) => {
        // It would stay in memory, because the book already let go of its files.
        if (this.#closed) throw new Error("Closed");
        return typeof data === "string" && isPage(detail.type) ? clean(data, detail.type) : data;
      });
    });
    const view = document.createElement("foliate-view") as View;
    this.#view = view;
    view.addEventListener("load", (event) => {
      const { doc, index } = (event as CustomEvent<{ doc: Document; index: number }>).detail;
      listen(doc, this.area, this.input);
      hideTaps(doc, () => !this.#scrolls);
      const section = book.sections[index];
      followLinks(doc, section.createDocument, (address) => {
        if (/^[a-z][a-z\d+.-]*:/i.test(address)) return openOutside(address);
        void view.goTo(section.resolveHref?.(address) ?? address);
      });
    });
    hideTaps(view, () => !this.#scrolls);
    view.addEventListener("external-link", (event) => {
      event.preventDefault();
      const { href_ } = (event as CustomEvent<{ href_: string }>).detail;
      openOutside(href_);
    });
    let keeping: ReturnType<typeof setTimeout>;
    this.keep = () => {
      clearTimeout(keeping);
      const place = this.#place;
      this.#place = undefined;
      if (place) void opened.keepPlace(place).catch(() => {});
    };
    view.addEventListener("relocate", (event) => {
      const { cfi, fraction, tocItem } = (event as CustomEvent<Place>).detail;
      this.state.setState({ progress: fraction, chapter: tocItem?.href });
      this.#showProgress();
      if (!this.#now.open) return;
      this.#place = cfi;
      clearTimeout(keeping);
      keeping = setTimeout(this.keep, 500);
    });
    this.sheet.append(view);
    await view.open(book);
    if (this.#closed) return;
    this.state.setState({ fixed: view.isFixedLayout, chapters: chaptersOf(book.toc ?? []) });
    this.#look();
    this.#unsubscribe = useReaderSettings.subscribe(() => this.#look());
    await view.init({ lastLocation: opened.place, showTextStart: true });
    if (!this.#closed) this.state.setState({ open: true });
  }

  close() {
    this.keep();
    this.#closed = true;
    this.#unsubscribe();
    try {
      this.#view?.close();
    } catch {
      // It can't before its first chapter is there.
    }
    this.#view?.remove();
    this.#book?.destroy?.();
  }

  #look() {
    const settings = useReaderSettings.getState();
    const view = this.#view;
    if (!view?.renderer || view.isFixedLayout) return;
    const { layout } = settings;
    this.#scrolls = layout === "scroll";
    const two = layout === "two";
    const attributes = {
      flow: this.#scrolls ? "scrolled" : "paginated",
      margin: "56px",
      gap: two ? "12%" : "20%",
      // Decides how many columns fit. One page always is one.
      "max-inline-size": two ? "420px" : this.#scrolls ? "640px" : "2000px",
      "max-block-size": "2000px",
      "max-column-count": two ? "2" : "1",
    };
    const { renderer } = view;
    for (const [name, value] of Object.entries(attributes))
      if (renderer.getAttribute(name) !== value) renderer.setAttribute(name, value);
    renderer.toggleAttribute("animated", !matchMedia("(prefers-reduced-motion: reduce)").matches);
    renderer.setStyles?.(bookStyles(settings, colorsOf(settings)));
    this.#showProgress();
  }

  /** At the foot of the page, like in a printed book. */
  #showProgress() {
    const feet = this.#view?.renderer?.feet;
    if (feet?.length) feet.at(-1)!.textContent = `${Math.round(this.#now.progress * 100)}%`;
  }

  turn(by: 1 | -1, sideways: boolean) {
    const view = this.#view;
    // Arrows and the edges of the page follow the direction of the text.
    if (by > 0) void (sideways ? view?.goRight() : view?.next());
    else void (sideways ? view?.goLeft() : view?.prev());
  }
  goToFraction(fraction: number) {
    void this.#view?.goToFraction(fraction);
  }
  goToChapter({ href }: Chapter) {
    if (href) void this.#view?.goTo(href);
  }

  async search(
    query: string,
    signal: AbortSignal,
    color: string,
    onFound: (found: Found[]) => void,
  ) {
    const view = this.#view!;
    let order = 0;
    for await (const result of view.search({ query, drawOptions: { color } })) {
      if (signal.aborted || result === "done") return;
      if (!("subitems" in result)) continue;
      onFound(
        result.subitems.map(({ cfi, excerpt }) => ({
          id: cfi,
          order: order++,
          place: result.label.trim(),
          ...excerpt,
          open: () => void view.goTo(cfi),
        })),
      );
    }
  }
  stopSearch() {
    this.#view?.clearSearch();
  }
}
