// Turning Markdown into sections of HTML and a table of contents. The HTML can hold anything the file did,
// so it has to be sanitized before it's shown.
import type { TocItem } from 'foliate-js/view.js'
import { Marked, type Token } from 'marked'

const LONGEST_SECTION = 60_000 // Longer ones are split, because laying out a whole book at once is slow.
const FRONT_MATTER = /^---\n[\s\S]*?\n---(?:\n|$)/

const marked = new Marked({ gfm: true })

type Heading = { depth: number; label: string; href: string }

export function parseMarkdown(text: string): { sections: string[]; toc: TocItem[] } {
  const sections: string[] = []
  const headings: Heading[] = []
  const slug = slugger()

  for (const token of marked.lexer(text.replace(FRONT_MATTER, ''))) {
    let html = marked.parser([token])
    if (token.type === 'heading') {
      const label = textOf(token.tokens ?? [])
      const id = slug(label)
      headings.push({ depth: token.depth, label, href: `#${id}` })
      html = html.replace(/^<h\d/, `$& id="${id}"`)
    }
    const isFull = token.type === 'heading' && (sections.at(-1)?.length ?? 0) > LONGEST_SECTION
    if (!sections.length || isFull) sections.push('')
    sections[sections.length - 1] += html
  }
  return { sections, toc: nest(headings) }
}

const textOf = (tokens: Token[]): string =>
  tokens.map((token) => ('tokens' in token && token.tokens ? textOf(token.tokens) : 'text' in token ? token.text : '')).join('')

/** Gives headings the same ids as GitHub, so links to them such as #getting-started work. */
function slugger() {
  const used = new Map<string, number>()
  return (label: string) => {
    const slug = label.trim().toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, '').replace(/\s/g, '-')
    const times = used.get(slug) ?? 0
    used.set(slug, times + 1)
    return times ? `${slug}-${times}` : slug
  }
}

/** Puts every heading under the last one that's bigger. */
function nest(headings: Heading[]): TocItem[] {
  const top: TocItem[] = []
  const open = [{ depth: 0, items: top }]
  for (const { depth, label, href } of headings) {
    while (open.at(-1)!.depth >= depth) open.pop()
    const subitems: TocItem[] = []
    open.at(-1)!.items.push({ label, href, subitems })
    open.push({ depth, items: subitems })
  }
  return top
}
