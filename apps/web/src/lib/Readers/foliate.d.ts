declare module 'foliate-js/view.js' {
  export interface Entry { label: string; href: string; subitems?: Entry[] }
  export interface Book {
    toc?: Entry[]
    transformTarget: EventTarget
    destroy(): void
  }
  export function makeBook(file: File): Promise<Book>
  export class View extends HTMLElement {
    renderer: HTMLElement & { setStyles?(css: string): void }
    isFixedLayout: boolean
    open(book: Book): Promise<void>
    init(params: { lastLocation?: string; showTextStart: boolean }): Promise<void>
    close(): void
    prev(): Promise<void>
    next(): Promise<void>
    resolveCFI(cfi: string): { index: number; anchor(doc: Document): Range }
    getCFI(index: number, range: Range): string
    goTo(href: string): Promise<void>
  }
}
