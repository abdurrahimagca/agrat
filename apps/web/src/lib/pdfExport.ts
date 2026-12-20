import { PDFDocument, rgb, type PDFPage } from 'pdf-lib'
import type { Mark } from './documentExport'

type Stroke = { surface: 'page' | 'sketch'; points: number[][]; width: number }

function color(hex: string) {
  const n = parseInt(hex.slice(1), 16)
  return rgb((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255)
}

// Selection coordinates are relative to the displayed crop box, with top-left origin.
function geometry(page: PDFPage) {
  const { x, y, width, height } = page.getCropBox()
  const rotation = (page.getRotation().angle + 360) % 360
  function map(u: number, v: number) {
    if (rotation === 90) return { x: x + v * width, y: y + u * height }
    if (rotation === 180) return { x: x + (1 - u) * width, y: y + v * height }
    if (rotation === 270) return { x: x + (1 - v) * width, y: y + (1 - u) * height }
    return { x: x + u * width, y: y + (1 - v) * height }
  }
  return { map, width: rotation % 180 ? height : width }
}

function drawStroke(page: PDFPage, stroke: Stroke, hex: string) {
  const { map, width } = geometry(page)
  const ink = color(hex)
  let previous
  for (const [x, y, pressure] of stroke.points) {
    const end = map(x, y)
    const thickness = Math.max(0.2, stroke.width * width * (pressure || 0.5) * 2)
    if (previous) page.drawLine({ start: previous, end, thickness, color: ink })
    page.drawCircle({ ...end, size: thickness / 2, color: ink })
    previous = end
  }
}

// Rasterize the appendix in the browser so annotations can use any installed script.
async function appendix(doc: PDFDocument, comments: string[]) {
  if (!comments.length) return
  const canvas = document.createElement('canvas')
  canvas.width = 1224
  canvas.height = 1584
  const ctx = canvas.getContext('2d')!
  ctx.font = '25px sans-serif'
  let y = 100
  async function flush() {
    const png = await doc.embedPng(canvas.toDataURL())
    doc.addPage([612, 792]).drawImage(png, { width: 612, height: 792 })
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    y = 100
  }
  async function draw(line: string) {
    if (y > 1500) await flush()
    ctx.fillText(line, 80, y)
    y += 36
  }
  for (const comment of comments) {
    for (const paragraph of comment.split('\n')) {
      let line = ''
      for (const ch of paragraph) {
        if (ctx.measureText(line + ch).width > 1064) {
          await draw(line)
          line = ''
        }
        line += ch
      }
      await draw(line)
    }
    y += 36
  }
  await flush()
}

export async function annotatedPdf(bytes: ArrayBuffer, marks: Mark[]) {
  const doc = await PDFDocument.load(bytes)
  const pages = doc.getPages()
  const sketches = new Map<number, PDFPage>()
  const comments: string[] = []
  for (const mark of marks) {
    const n = mark.anchor.page
    if (mark.orphaned_at || !n || !pages[n - 1]) continue
    const page = pages[n - 1]
    const { map } = geometry(page)
    if (mark.kind === 'ink' && mark.body) {
      const stroke: Stroke = JSON.parse(mark.body)
      let target = page
      if (stroke.surface === 'sketch') {
        if (!sketches.has(n)) {
          const sheet = doc.addPage([page.getWidth(), page.getHeight() + 32])
          sheet.drawText('Sketch / page ' + n, { x: 12, y: page.getHeight() + 10, size: 12 })
          sketches.set(n, sheet)
        }
        target = sketches.get(n)!
        // Reserve the heading outside the drawing area.
        const scale = page.getHeight() / target.getHeight()
        for (const point of stroke.points) point[1] = 1 - scale + scale * point[1]
      }
      drawStroke(target, stroke, mark.color ?? '#222222')
      continue
    }
    if (mark.kind === 'comment') {
      comments.push(['Page ' + n, mark.anchor.quote, mark.guest_name, mark.body].filter(Boolean).join('\n'))
    }
    for (const [x, y, w, h] of mark.anchor.quads ?? []) {
      const start = map(x, y)
      const end = map(x + w, y + h)
      page.drawRectangle({
        x: Math.min(start.x, end.x), y: Math.min(start.y, end.y),
        width: Math.abs(end.x - start.x), height: Math.abs(end.y - start.y),
        color: color(mark.color ?? (mark.kind === 'comment' ? '#79b7fa' : '#ffdb45')), opacity: 0.35,
      })
    }
  }
  await appendix(doc, comments)
  return doc.save()
}
