import type { PageViewport } from 'pdfjs-dist'
import type { TextContent, TextItem } from 'pdfjs-dist/types/src/display/api'
import type { Block, Line } from 'tesseract.js'

const FONT = 'recognized'
const LEAST_SURE = 50 // Of 100. Words below this are mostly specks and pictures taken for letters.

/** Turns what was read in a picture of a page into text as pdf.js has it: one item per word, in the page's coordinates. */
export function toTextContent(blocks: Block[], picture: PageViewport): TextContent {
  const lines = blocks.flatMap((block) => block.paragraphs).flatMap((paragraph) => paragraph.lines)
  return {
    items: lines.flatMap((line) => wordsOf(line, picture)),
    styles: { [FONT]: { fontFamily: 'sans-serif', ascent: 0.8, descent: -0.2, vertical: false } },
    lang: null,
  }
}

function wordsOf({ words, baseline, rowAttributes }: Line, picture: PageViewport): TextItem[] {
  const size = rowAttributes.rowHeight
  const slope = (baseline.y1 - baseline.y0) / (baseline.x1 - baseline.x0 || 1)
  const readable = words.filter((word) => word.confidence >= LEAST_SURE)

  return readable.map(({ text, bbox }, i) => {
    const next = readable[i + 1]
    const x = bbox.x0
    const y = baseline.y0 + slope * (x - baseline.x0)
    const [left, bottom] = picture.convertToPdfPoint(x, y) as [number, number]
    const [rightX, rightY] = picture.convertToPdfPoint(x + size, y) as [number, number]
    const [topX, topY] = picture.convertToPdfPoint(x, y - size) as [number, number]
    const height = Math.hypot(rightX - left, rightY - bottom)
    return {
      str: next ? `${text} ` : text, // The space reaches the next word, so a selection has no gaps.
      dir: 'ltr',
      width: (((next?.bbox.x0 ?? bbox.x1) - x) / size) * height,
      height,
      transform: [rightX - left, rightY - bottom, topX - left, topY - bottom, left, bottom],
      fontName: FONT,
      hasEOL: !next,
    }
  })
}
