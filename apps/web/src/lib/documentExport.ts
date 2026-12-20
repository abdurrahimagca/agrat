export type Mark = {
  kind: 'comment' | 'highlight' | 'ink'
  anchor: { page?: number; quote?: string; quads?: number[][] }
  body?: string
  color?: string
  orphaned_at?: number
  guest_name?: string
}

export type Snapshot = { version_id: string; annotations: Mark[] }

function literal(text: string) {
  return text.replace(/[\\`*_{}[\]()<>!#~|]/g, '\\$&')
}

export function markdown(source: string, snapshot: Snapshot, base: string) {
  const passages = snapshot.annotations.flatMap(mark => {
    if (mark.kind === 'ink') return []
    const quote = mark.anchor.quote?.split(/\r?\n/).map(s => '> ' + literal(s)).join('\n')
    const link = base + '/' + snapshot.version_id + '/' + encodeURIComponent(JSON.stringify(mark.anchor)).replaceAll('(', '%28').replaceAll(')', '%29')
    const location = mark.anchor.page ? 'Page ' + mark.anchor.page : 'Source'
    const citation = mark.orphaned_at ? 'Unresolved passage' : `[${location}](<${link}>)`
    const comment = mark.body && literal((mark.guest_name ? mark.guest_name + ' — ' : '') + mark.body)
    return [[quote, comment, citation].filter(Boolean).join('\n\n')]
  })
  return [source, ...passages].filter(Boolean).join('\n\n')
}
