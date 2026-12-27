import type { PageViewport } from "pdfjs-dist";
import type { TextContent, TextItem } from "pdfjs-dist/types/src/display/api";
import type { Block, Line } from "tesseract.js";

const font = "recognized";
/** Of 100. Words below this are mostly specks and pictures taken for letters. */
const leastSure = 50;

/**
 * Turns what was read in a picture of a page into text as pdf.js has it: one item for each word,
 * in the page's own coordinates.
 */
export function toTextContent(blocks: Block[], picture: PageViewport): TextContent {
  const lines = blocks
    .flatMap(({ paragraphs }) => paragraphs)
    .flatMap(({ lines }) => lines);
  return {
    items: lines.flatMap((line) => wordsOf(line, picture)),
    styles: {
      [font]: {
        fontFamily: "sans-serif",
        ascent: 0.8,
        descent: -0.2,
        vertical: false,
      },
    },
    lang: null,
  };
}

function wordsOf({ words, baseline, rowAttributes }: Line, picture: PageViewport): TextItem[] {
  const size = rowAttributes.rowHeight;
  const slope = (baseline.y1 - baseline.y0) / (baseline.x1 - baseline.x0 || 1);
  const readable = words.filter(({ confidence }) => confidence >= leastSure);

  return readable.map(({ text, bbox }, index) => {
    const next = readable[index + 1];
    const x = bbox.x0;
    const y = baseline.y0 + slope * (x - baseline.x0);
    const [left, bottom] = picture.convertToPdfPoint(x, y);
    const [rightX, rightY] = picture.convertToPdfPoint(x + size, y);
    const [topX, topY] = picture.convertToPdfPoint(x, y - size);
    const height = Math.hypot(rightX - left, rightY - bottom);
    return {
      // The space reaches the next word, so a selection has no gaps.
      str: next ? text + " " : text,
      dir: "ltr",
      width: (((next?.bbox.x0 ?? bbox.x1) - x) / size) * height,
      height,
      transform: [rightX - left, rightY - bottom, topX - left, topY - bottom, left, bottom],
      fontName: font,
      hasEOL: !next,
    };
  });
}
