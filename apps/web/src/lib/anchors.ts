export type TextAnchor = {
  kind: 'md' | 'pdf'
  start: number
  end: number
  quote: string
  prefix: string
  suffix: string
  page?: number
  quads?: number[][]
}
type Cell = [number, number]
export type Anchor = TextAnchor
  | { kind: 'epub'; cfi: string; quote: string }
  | { kind: 'csv'; from: Cell; to: Cell }
  | { kind: 'document' }
export type SelectionInfo = { anchor: Anchor; rect: DOMRect }

export function locate(text: string, anchor: TextAnchor) {
  const { quote, prefix, suffix, start, end } = anchor
  if (!quote) return null
  if (text.slice(start, end) === quote) return start
  let best: number | null = null
  let score = -1
  // Don't silently reattach an ambiguous quote to a different paragraph.
  for (let i = text.indexOf(quote); i !== -1; i = text.indexOf(quote, i + 1)) {
    const match = Number(!!prefix && text.slice(Math.max(0, i - prefix.length), i) === prefix)
      + Number(!!suffix && text.startsWith(suffix, i + quote.length))
    if (match > score) {
      score = match
      best = i
    } else if (match === score) best = null
  }
  return best
}

function textRange(node: HTMLElement, start: number, end: number) {
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT)
  const range = new Range()
  let offset = 0
  while (walker.nextNode()) {
    const current = walker.currentNode
    const next = offset + current.textContent!.length
    if (offset <= start && start < next) range.setStart(current, start - offset)
    if (end <= next) {
      range.setEnd(current, end - offset)
      return range
    }
    offset = next
  }
}

const unit = (n: number) => Math.max(0, Math.min(1, n))
export function capture(content: HTMLElement): SelectionInfo | null {
  const selection = document.getSelection()
  if (!selection?.rangeCount || selection.isCollapsed) return null
  const range = selection.getRangeAt(0)
  const startNode = range.startContainer
  const root = (startNode instanceof Element ? startNode : startNode.parentElement)
    ?.closest<HTMLElement>('[data-anchor-kind]')
  if (!root || !content.contains(root) || !root.contains(range.endContainer)) return null
  const kind = root.dataset.anchorKind
  if (kind !== 'md' && kind !== 'pdf') return null
  const before = range.cloneRange()
  before.selectNodeContents(root)
  before.setEnd(startNode, range.startOffset)
  const start = before.toString().length
  const quote = range.toString()
  if (!quote.trim() || quote.length > 16000) return null
  const end = start + quote.length
  const text = root.textContent ?? ''
  const anchor: TextAnchor = { kind, start, end, quote,
    prefix: text.slice(Math.max(0, start - 48), start), suffix: text.slice(end, end + 48) }
  const rects = [...range.getClientRects()].filter(r => r.width && r.height)
  if (!rects.length) return null
  if (kind === 'pdf') {
    const box = root.getBoundingClientRect()
    anchor.page = Number(root.dataset.page)
    anchor.quads = rects.map(r => [unit((r.left - box.left) / box.width),
      unit((r.top - box.top) / box.height), unit(r.width / box.width), unit(r.height / box.height)])
  }
  return { anchor, rect: rects[0] }
}

// Undefined means the relevant page hasn't rendered yet. An empty array means
// a rendered text layer no longer contains an unambiguous match.
export function resolve(content: HTMLElement, anchor: Anchor): DOMRect[] | undefined {
  if (anchor.kind === 'csv') {
    const [[r1,c1],[r2,c2]] = [anchor.from, anchor.to]
    const rects = [...content.querySelectorAll<HTMLElement>('[data-row][data-col]')]
      .filter(node => {
        const row = Number(node.dataset.row), col = Number(node.dataset.col)
        return row >= r1 && row <= r2 && col >= c1 && col <= c2
      }).map(node => node.getBoundingClientRect())
    return rects.length ? rects : undefined
  }
  if (anchor.kind === 'epub') {
    const rects: DOMRect[] = []
    content.querySelector('[data-anchor-kind="epub"]')?.dispatchEvent(
      new CustomEvent('agrat:epub-resolve', { detail: {
        cfi: anchor.cfi, report: (rect: DOMRect) => rects.push(rect),
      } }))
    return rects.length ? rects : undefined
  }
  if (anchor.kind !== 'md' && anchor.kind !== 'pdf') return
  const root = content.querySelector<HTMLElement>(anchor.kind === 'md'
    ? '[data-anchor-kind="md"]' : '[data-page="' + Number(anchor.page) + '"]')
  if (!root || (anchor.kind === 'pdf' && !root.textContent)) return
  const start = locate(root.textContent ?? '', anchor)
  if (start === null) return []
  const range = textRange(root, start, start + anchor.quote.length)
  return range ? [...range.getClientRects()].filter(r => r.width && r.height) : undefined
}
