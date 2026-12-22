// foliate-js has no types. These cover the parts we use.
declare module 'foliate-js/view.js' {
  export type TocItem = { label: string; href: string; subitems?: TocItem[] }

  export type Section = {
    id: unknown
    size: number
    /** Returns the URL to show the section from. */
    load(): string | Promise<string>
    unload?(): void
    createDocument(): Document | Promise<Document>
  }

  export type Book = {
    sections: Section[]
    toc?: TocItem[]
    metadata?: { title?: unknown; language?: unknown }
    resolveHref(href: string): { index: number; anchor: (doc: Document) => Element | Range | number }
    splitTOCHref(href: string): [id: unknown, fragment: unknown]
    getTOCFragment(doc: Document, fragment: unknown): Node
    isExternal(href: string): boolean
    destroy?(): void
  }

  /** Where the reader is. The cfi is a stable address that survives other fonts and sizes. */
  export type Place = {
    cfi: string
    fraction: number
    tocItem?: TocItem
    time: { section: number; total: number }
  }

  export type SearchResult =
    | 'done'
    | { progress: number }
    | { label: string; subitems: { cfi: string; excerpt: { pre: string; match: string; post: string } }[] }

  export class View extends HTMLElement {
    book: Book
    isFixedLayout: boolean
    renderer: HTMLElement & {
      setStyles?(css: string): void
      /** The footers of the visible columns. Only when the text is in pages. */
      feet?: HTMLElement[] | null
      scrollBy(dx: number, dy: number): void
      /** In the direction of the text: where the visible part starts, how long it is, and how long the section is. */
      start: number
      size: number
      viewSize: number
    }
    open(book: Book): Promise<void>
    init(options: { lastLocation?: string | null; showTextStart?: boolean }): Promise<void>
    close(): void
    goTo(target: string): Promise<unknown>
    goToFraction(fraction: number): Promise<void>
    /** The distance only counts when the text scrolls. Without it, they move by a page. */
    prev(distance?: number): Promise<void>
    next(distance?: number): Promise<void>
    goLeft(): Promise<void>
    goRight(): Promise<void>
    search(options: { query: string; drawOptions?: { color: string } }): AsyncIterable<SearchResult>
    clearSearch(): void
  }

  export function makeBook(file: File): Promise<Book>
}
