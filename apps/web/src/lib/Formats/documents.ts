import Papa from 'papaparse'
import type { Item } from '../api'

export function formatOf(item: Pick<Item, 'name' | 'format'>) {
  const format = item.format?.toLowerCase()
  if (format?.startsWith('image/')) return 'image'
  if (format === 'text/html') return 'html'
  if (format === 'text/csv') return 'csv'
  if (format === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') return 'docx'
  const ext = format || item.name.split('.').pop()?.toLowerCase()
  if (/^(png|jpe?g|gif|webp|svg|avif|bmp)$/i.test(ext ?? '')) return 'image'
  return ext === 'htm' ? 'html' : ext
}

export function parseCSV(input: string) {
  const { data, errors } = Papa.parse<string[]>(input, { delimiter: ',', skipEmptyLines: true })
  if (errors.length) throw new Error(errors[0].message)
  return data
}

export function rowWindow(offset: number, height: number, count: number, size: number) {
  const start = Math.max(0, Math.floor(offset / size) - 4)
  const end = Math.min(count, Math.ceil((offset + height) / size) + 4)
  return { start, end }
}

export async function sheet(html: string) {
  const { default: purifier } = await import('dompurify')
  const fragment = purifier.sanitize(html, {
    RETURN_DOM_FRAGMENT: true,
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['style', 'form', 'input', 'button', 'textarea', 'select'],
    FORBID_ATTR: ['style', 'href', 'srcset'],
  })
  const div = document.createElement('div')
  if (!fragment) throw new Error('Invalid document')
  div.append(fragment)
  const text = div.textContent ?? ''
  const token = getComputedStyle(document.documentElement)
  const theme = ['font', 'text-read', 'measure', 'leading-body', 'ink', 'sheet', 's-4']
    .map(key => '--' + key + ':' + token.getPropertyValue('--' + key)).join(';')
  const srcdoc = `<!doctype html>
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
    <style>:root{${theme}} body{margin:auto;padding:var(--s-4);max-width:var(--measure);font:var(--text-read)/var(--leading-body) var(--font);color:var(--ink);background:var(--sheet);overflow-wrap:anywhere} img{max-width:100%}</style>
    ${div.innerHTML}`
  return { text, srcdoc }
}
