import { makeBook, type Place, type TocItem, type View } from "foliate-js/view.js";
import { listen, type ReaderInput } from "../input";
import type { Opened } from "../opened";
import type { Found } from "../Search";
import type { Settings } from "../settings";
import { Store } from "../store";
import type { Theme } from "../themes";
import { bookStyles } from "./styles";
import { hideTaps } from "./taps";

export type Chapter = { label: string; depth: number; href?: string };
type State = {
  open: boolean;
  /** From 0 to 1. */
  progress: number;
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

/** An open EPUB, on top of foliate-js. */
export class Book extends Store<State> {
  #view?: View;
  #closed = false;
  #scrolls = false;
  #place?: string;
  /** Remembers the place now instead of in a moment. */
  keep = () => {};

  constructor(
    private readonly sheet: HTMLElement,
    private readonly area: HTMLElement,
    private readonly input: () => ReaderInput,
  ) {
    super(initial);
  }

  async open(opened: Opened, settings: Settings, colors: Theme) {
    const book = await makeBook(new File([opened.blob], "book.epub"));
    if (this.#closed) return book.destroy?.();
    // The server's security policy stops scripts too. Without them there's also nothing to load.
    book.transformTarget?.addEventListener("load", (event) => {
      const { detail } = event as CustomEvent<{ isScript: boolean; allow: boolean }>;
      if (detail.isScript) detail.allow = false;
    });
    const view = document.createElement("foliate-view") as View;
    this.#view = view;
    view.addEventListener("load", (event) => {
      const { doc } = (event as CustomEvent<{ doc: Document }>).detail;
      listen(doc, this.area, this.input);
      hideTaps(doc, () => !this.#scrolls);
    });
    hideTaps(view, () => !this.#scrolls);
    // Otherwise the other site could reach back into this window.
    view.addEventListener("external-link", (event) => {
      event.preventDefault();
      const { href_ } = (event as CustomEvent<{ href_: string }>).detail;
      if (/^(https?|mailto):/i.test(href_)) open(href_, "_blank", "noopener,noreferrer");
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
      this.set({ progress: fraction, chapter: tocItem?.label?.trim() });
      this.#showProgress();
      if (!this.now.open) return;
      this.#place = cfi;
      clearTimeout(keeping);
      keeping = setTimeout(this.keep, 500);
    });
    this.sheet.append(view);
    await view.open(book);
    if (this.#closed) return;
    this.set({ fixed: view.isFixedLayout, chapters: chaptersOf(book.toc ?? []) });
    this.look(settings, colors);
    await view.init({ lastLocation: opened.place, showTextStart: true });
    if (!this.#closed) this.set({ open: true });
  }

  close() {
    this.keep();
    this.#closed = true;
    const view = this.#view;
    if (!view) return;
    view.close();
    view.remove();
    view.book?.destroy?.();
  }

  look(settings: Settings, colors: Theme) {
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
    renderer.setStyles?.(bookStyles(settings, colors));
    this.#showProgress();
  }

  /** At the foot of the page, like in a printed book. */
  #showProgress() {
    const feet = this.#view?.renderer?.feet;
    if (feet?.length) feet.at(-1)!.textContent = `${Math.round(this.now.progress * 100)}%`;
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
