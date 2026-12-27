// foliate-js has no types. These cover the parts we use.
declare module "foliate-js/view.js" {
  export type TocItem = { label?: string; href?: string; subitems?: TocItem[] | null };

  export type Book = {
    dir?: "ltr" | "rtl";
    toc?: TocItem[] | null;
    sections: { createDocument: () => Promise<Document>; resolveHref?(href: string): string }[];
    /** Says "load" for every file of the book, and "data" with what's in it, before it's used. */
    transformTarget?: EventTarget;
    destroy?(): void;
  };

  /** Where the reader is. The cfi is an address that stays right with other fonts and sizes. */
  export type Place = { cfi: string; fraction: number; tocItem?: TocItem };

  export type SearchResult =
    | "done"
    | { progress: number }
    | {
        label: string;
        subitems: {
          cfi: string;
          excerpt: import("../find").Excerpt;
        }[];
      };

  export class View extends HTMLElement {
    book: Book;
    isFixedLayout: boolean;
    renderer: HTMLElement & {
      setStyles?(css: string): void;
      /** The footers of the visible columns. Only when the text is in pages. */
      feet?: HTMLElement[] | null;
    };
    open(book: Book): Promise<void>;
    init(options: { lastLocation?: string; showTextStart?: boolean }): Promise<void>;
    close(): void;
    goTo(target: string): Promise<unknown>;
    goToFraction(fraction: number): Promise<void>;
    prev(): Promise<void>;
    next(): Promise<void>;
    goLeft(): Promise<void>;
    goRight(): Promise<void>;
    search(options: {
      query: string;
      drawOptions?: { color: string };
    }): AsyncIterable<SearchResult>;
    clearSearch(): void;
  }

  export function makeBook(file: File): Promise<Book>;
}
