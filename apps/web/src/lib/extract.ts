import { request } from './api'
import { Parser } from 'htmlparser2'
import { unzipSync } from 'fflate'

type Pending = { id: string; format: string; name: string; version: string }

export function markupText(source: string) {
  let text = ''
  let skip = 0
  const hidden = new Set(['head', 'style', 'script'])
  const parser = new Parser({
    onopentag(name) {
      if (hidden.has(name)) skip++
    },
    ontext(part) {
      if (!skip) text += part
    },
    onclosetag(name) {
      if (hidden.has(name)) skip--
      if (['p', 'w:p', 'br', 'div', 'td', 'li'].includes(name)) text += '\n'
    },
  })
  parser.end(source)
  return text.trim()
}

async function extract(item: Pending, file: Blob) {
  const sections: { locator: string; text: string }[] = []
  function add(locator: string, text: string) {
    for (let i = 0; i < text.length; i += 100000) sections.push({ locator, text: text.slice(i, i + 100000) })
  }
  const ext = (item.name.split('.').pop() || '').toLowerCase()
  const fmt = item.format === 'image' ? 'image' : item.format || ext
  if (fmt === 'pdf') {
    const pdf = await import('pdfjs-dist')
    pdf.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
    const task = pdf.getDocument({ data: await file.arrayBuffer() })
    try {
      const doc = await task.promise
      for (let n = 1; n <= doc.numPages; n++) {
        const page = await doc.getPage(n)
        const text = await page.getTextContent()
        add('page:' + n, text.items.map((chunk) => ('str' in chunk ? chunk.str : '')).join(' '))
        page.cleanup()
      }
    } finally {
      await task.destroy()
    }
  } else if (fmt === 'epub' || fmt === 'docx') {
    let total = 0
    const entries = unzipSync(new Uint8Array(await file.arrayBuffer()), {
      filter(entry) {
        if (!(fmt === 'docx' ? entry.name === 'word/document.xml' : /\.x?html?$/i.test(entry.name)))
          return false
        total += entry.originalSize
        if (total > 16 * 1024 * 1024) throw Error('Archive too large')
        return true
      },
    })
    for (const [name, bytes] of Object.entries(entries))
      add(name, markupText(new TextDecoder().decode(bytes)))
  } else if (fmt === 'html') add('html', markupText(await file.text()))
  else if (['md', 'txt', 'csv', 'markdown'].includes(fmt)) add(fmt, await file.text())
  else add('image', item.name)
  return sections
}

export async function indexPending(signal: AbortSignal) {
  const { results } = await request<{ results: Pending[] }>('/search/pending', { signal })
  for (const item of results) {
    if (signal.aborted) return
    try {
      const res = await fetch('/api/items/' + item.id + '/content?version=' + item.version, { signal })
      if (!res.ok) continue
      const sections = await extract(item, await res.blob())
      await request('/search/' + item.id, {
        method: 'PUT',
        body: JSON.stringify({ version: item.version, sections }),
        signal,
      })
    } catch (error) {
      if (!signal.aborted) console.warn('Indexing skipped', item.id, error)
    }
  }
}
