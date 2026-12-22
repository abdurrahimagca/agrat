import type { Book, TocItem } from 'foliate-js/view.js'

/** For what the documents themselves don't style, because they're only text. */
const STYLES = `
  img { max-width: 100%; }
  table { border-collapse: collapse; margin-block: 1em; }
  th, td { padding: 0.3em 0.8em; border: 1px solid color-mix(in srgb, currentColor 30%, transparent); text-align: start; }
  blockquote { margin-inline: 0; padding-inline-start: 1em; border-inline-start: 3px solid color-mix(in srgb, currentColor 30%, transparent); }
  pre { padding-inline-start: 1em; }
  pre, code { font-family: ui-monospace, monospace; font-size: 0.9em; }
  hr { border: 0; border-top: 1px solid color-mix(in srgb, currentColor 30%, transparent); margin-block: 2em; }
  li:has(> input) { list-style: none; }
`

/**
 * Makes a book out of HTML, so any text we can turn into HTML gets the same reader as an EPUB. Every section starts on
 * a new page. An address in it is the number of a section, or #id for an element in any of them.
 */
export function htmlBook(sections: string[], toc: TocItem[]): Book {
  const pages = (sections.length ? sections : ['']).map(
    (html) => `<!doctype html><meta charset="utf-8"><style>${STYLES}</style><body>${html}</body>`,
  )

  function find(href: string): { index: number; id: string | null } {
    if (!href.startsWith('#')) return { index: Number(href), id: null }
    const id = decodeURIComponent(href.slice(1))
    return { index: pages.findIndex((page) => page.includes(`id="${id}"`)), id }
  }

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
    toc,
    resolveHref(href) {
      const { index, id } = find(href)
      return { index, anchor: (doc) => (id && doc.getElementById(id)) || 0 }
    },
    splitTOCHref(href) {
      const { index, id } = find(href)
      return [index, id]
    },
    getTOCFragment: (doc, id) => (typeof id === 'string' && doc.getElementById(id)) || doc.body,
    isExternal: (href) => /^[a-z]+:/i.test(href),
  }
}
