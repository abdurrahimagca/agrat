import type { Book } from 'foliate-js/view.js'

export type Chapter = { title: string | null; html: string }

/** Makes a book out of HTML, so any text we can turn into HTML gets the same reader as an EPUB. */
export function htmlBook(chapters: Chapter[]): Book {
  const pages = chapters.map(({ html }) => `<!doctype html><meta charset="utf-8"><body>${html}</body>`)
  return {
    sections: pages.map((page, id) => {
      let url: string | undefined
      return {
        id,
        size: page.length,
        load: () => (url ??= URL.createObjectURL(new Blob([page], { type: 'text/html' }))),
        unload() {
          if (url) URL.revokeObjectURL(url)
          url = undefined
        },
        createDocument: () => new DOMParser().parseFromString(page, 'text/html'),
      }
    }),
    // A chapter's address is its number.
    toc: chapters.flatMap(({ title }, i) => (title ? [{ label: title, href: String(i) }] : [])),
    resolveHref: (href) => ({ index: Number(href), anchor: () => 0 }),
    splitTOCHref: (href) => [Number(href), null],
    getTOCFragment: (doc) => doc.body,
    isExternal: (href) => /^[a-z]+:/i.test(href),
  }
}
