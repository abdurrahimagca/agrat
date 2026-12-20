import { expect, test } from 'bun:test'
import { PDFDocument } from 'pdf-lib'
import { markdown } from '../src/lib/documentExport'
import { annotatedPdf } from '../src/lib/pdfExport'

test('Markdown preserves original links, quotes untrusted text and points to the saved version', () => {
  const source = 'Hello [source](https://example.org)'
  const output = markdown(source, { version_id: 'v1', annotations: [
    { kind: 'comment', anchor: { quote: 'first\n<script>' }, body: 'See [comment]' },
    { kind: 'ink', anchor: {}, body: 'stroke bytes' },
  ] }, 'https://agrat.space/#/cite/id')
  expect(output.startsWith(source)).toBe(true)
  expect(output).toContain('> first\n> \\<script\\>')
  expect(output).toContain('https://agrat.space/#/cite/id/v1/')
  expect(output).not.toContain('stroke bytes')
})

test('burn highlights and ink into copied pages with separate sketch sheets', async () => {
  const original = await PDFDocument.create()
  original.addPage([300,400])
  const raw = (await original.save()).buffer as ArrayBuffer
  const result = await annotatedPdf(raw, [
    { kind: 'highlight', anchor: {page: 1, quads: [[0.1,0.2,0.6,0.1]]} },
    { kind: 'ink', anchor: {page: 1}, body: JSON.stringify({ surface: 'page', points: [[0,0,0.5],[1,1,1]], width: 0.01 }) },
    { kind: 'ink', anchor: {page: 1}, body: JSON.stringify({ surface: 'sketch', points: [[0,0,1]], width: 0.01 }) },
  ])
  const pdf = await PDFDocument.load(result)
  expect(pdf.getPageCount()).toBe(2)
  expect(pdf.getPage(0).node.Contents()).toBeDefined()
  expect((await PDFDocument.load(raw)).getPageCount()).toBe(1)
})
