export type Anchor = {
  kind: string
  quote?: string
  start?: number
  end?: number
  page?: number
  cfi?: string
  line?: number
}

export function citation(hash: string) {
  const match = /^#\/cite\/([\w-]+)\/([\w-]+)\/([^/]+)$/.exec(hash)
  if (!match) return
  try {
    const anchor: Anchor = JSON.parse(decodeURIComponent(match[3]))
    if (!anchor || typeof anchor.kind !== 'string' || (anchor.quote != null && typeof anchor.quote !== 'string')) return
    for (const n of [anchor.start, anchor.end, anchor.page, anchor.line]) {
      if (n != null && (!Number.isSafeInteger(n) || n < 0)) return
    }
    return { id: match[1], version: match[2], anchor }
  } catch {
    return
  }
}

export function cite(id: string, version: string | null, anchor: Anchor) {
  return '#/cite/' + id + '/' + (version || 'current') + '/' + encodeURIComponent(JSON.stringify(anchor))
}

export function references(text: string) {
  const links = []
  for (const [index, line] of text.split('\n').entries()) {
    for (const match of line.matchAll(/#\/cite\/[\w-]+\/[\w-]+\/%7B\S*?%7D/gi)) {
      const target = citation(match[0])
      if (target) links.push({ ...target, line: index + 1 })
    }
  }
  return links
}
