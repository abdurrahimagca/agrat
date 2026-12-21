import { citation, type Anchor } from '../../../citations'
import type { Item } from './api'

export async function source(id: string) {
  const response = await fetch('/api/items/' + id + '/citations')
  if (!response.ok) throw new Error('Missing source')
  return await response.json() as {
    item: Item & { space_id: string; current_version_id: string | null }
    backlinks: { id: string; name: string; line: number }[]
  }
}

export function localCitation(value: string) {
  try {
    const url = new URL(value, location.origin)
    if (url.origin === location.origin && url.pathname === '/') return citation(url.hash)
  } catch {
    return
  }
}

export function cards(node: HTMLElement) {
  const names = new Map<string, Promise<string>>()
  function render() {
    for (const a of node.querySelectorAll('a:not(.quote)')) {
      const target = localCitation(a.getAttribute('href') ?? '')
      if (!target || !target.anchor.quote) continue
      const { anchor, id } = target
      const meta = document.createElement('small')
      const title = document.createElement('strong')
      title.textContent = target.anchor.quote
      const label = document.createElement('u')
      label.textContent = 'Open source'
      a.classList.add('quote')
      a.replaceChildren(meta, title, label)
      if (!names.has(id)) names.set(id, source(id).then(r => r.item.name).catch(() => 'Unavailable'))
      names.get(id)?.then(name => {
        meta.textContent = name
        label.textContent = name + (anchor.page ? ', page ' + anchor.page : '')
      })
    }
  }
  const observer = new MutationObserver(render)
  observer.observe(node, { childList: true, subtree: true })
  render()
  return () => observer.disconnect()
}

function highlight(node: Element, anchor: Anchor) {
  const text = node.textContent ?? ''
  const quote = anchor.quote
  if (!quote) return false
  let start = anchor.start ?? 0
  if (!text.startsWith(quote, start)) start = text.indexOf(quote)
  if (start < 0) return false
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT)
  const range = new Range()
  let offset = 0
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const end = offset + (n.textContent?.length ?? 0)
    if (offset <= start && start < end) range.setStart(n, start - offset)
    if (end >= start + quote.length) {
      range.setEnd(n, start + quote.length - offset)
      if (CSS.highlights) CSS.highlights.set('passage', new Highlight(range))
      else {
        const selection = window.getSelection()
        selection?.removeAllRanges()
        selection?.addRange(range)
      }
      range.startContainer.parentElement?.scrollIntoView({ block: 'center' })
      return true
    }
    offset = end
  }
  return false
}

export function locate(target: NonNullable<ReturnType<typeof citation>>) {
  const { anchor } = target
  window.dispatchEvent(new CustomEvent('agrat:locate', { detail: target }))
  if (!anchor.quote && !anchor.line && !anchor.page) return
  const main = document.querySelector('main')
  if (!main) return
  let scrolled = false
  function find() {
    if (!main) return
    if (anchor.line) {
      const input = main.querySelector('textarea')
      if (!input) return
      const lines = input.value.split('\n')
      const start = lines.slice(0, anchor.line - 1).join('\n').length + (anchor.line > 1 ? 1 : 0)
      input.focus()
      input.setSelectionRange(start, start + (lines[anchor.line - 1]?.length ?? 0))
      input.scrollTop = (anchor.line - 1) * parseFloat(getComputedStyle(input).lineHeight)
      observer.disconnect()
      return
    }
    const node = main.querySelector(anchor.page ? '[data-page="' + anchor.page + '"]' : '[data-anchor-kind]')
    if (!node) return
    if (!scrolled) node.scrollIntoView({ block: 'center' })
    scrolled = true
    if (highlight(node, anchor)) observer.disconnect()
  }
  const observer = new MutationObserver(find)
  observer.observe(main, { childList: true, subtree: true })
  find()
  return () => {
    observer.disconnect()
    CSS.highlights?.delete('passage')
  }
}
