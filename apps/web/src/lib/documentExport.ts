export type Mark = {
  kind: 'comment' | 'highlight' | 'ink'
  anchor: { kind?: string; page?: number; quote?: string; quads?: number[][] }
  body?: string | null
  color?: string | null
  orphaned_at?: number | null
  guest_name?: string | null
}

export type Snapshot = { version_id: string | null; annotations: Mark[] }

function literal(text: string) {
  return text.replace(/[\\`*_{}[\]()<>!#~|]/g, '\\$&')
}

export function markdown(source: string, snapshot: Snapshot, base: string) {
  const passages = snapshot.annotations.flatMap(mark => {
    if (mark.kind === 'ink') return []
    const quote = mark.anchor.quote?.split(/\r?\n/).map(s => '> ' + literal(s)).join('\n')
    const link = base + '/' + (snapshot.version_id ?? 'current') + '/' + encodeURIComponent(JSON.stringify(mark.anchor)).replaceAll('(', '%28').replaceAll(')', '%29')
    const location = mark.anchor.page ? 'Page ' + mark.anchor.page : 'Source'
    const citation = mark.orphaned_at ? 'Unresolved passage' : `[${location}](<${link}>)`
    const comment = mark.body && literal((mark.guest_name ? mark.guest_name + ' — ' : '') + mark.body)
    return [[quote, comment, citation].filter(Boolean).join('\n\n')]
  })
  return [source, ...passages].filter(Boolean).join('\n\n')
}
