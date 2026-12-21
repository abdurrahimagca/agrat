// Virtualized readers mount asynchronously. Navigate to the page first, then
// find the actual text node once its layer is available.
export function revealMatch(locator: string | null, query: string) {
  const raw = locator?.startsWith('page:') ? Number(locator.slice(5)) : null
  const page = raw && Number.isInteger(raw) && raw > 0 ? raw : null
  let navigated = false
  const highlight = CSS.highlights
  const root = document.querySelector('main')
  if (!root || !query) return
  function find() {
    const target = page ? root!.querySelector('[data-page="' + page + '"]') : root
    if (!target) return false
    if (page && !navigated) {
      target.scrollIntoView({ block: 'start' })
      navigated = true
    }
    const nodes = document.createTreeWalker(target, NodeFilter.SHOW_TEXT)
    for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
      if (node.parentElement?.closest('h2,button,[data-excerpt]')) continue
      const text = node.textContent || ''
      const pos = text.toLowerCase().indexOf(query.toLowerCase())
      if (pos < 0 || pos + query.length > text.length) continue
      node.parentElement?.scrollIntoView({ block: 'center' })
      if (highlight) {
        const range = document.createRange()
        range.setStart(node, pos)
        range.setEnd(node, pos + query.length)
        highlight.set('agrat-search', new Highlight(range))
      }
      return true
    }
    return false
  }
  const watcher = new MutationObserver(() => {
    if (find()) watcher.disconnect()
  })
  if (!find()) watcher.observe(root, { childList: true, subtree: true, characterData: true })
  const deadline = setTimeout(() => watcher.disconnect(), 10000)
  return () => {
    clearTimeout(deadline)
    watcher.disconnect()
    highlight?.delete('agrat-search')
  }
}
