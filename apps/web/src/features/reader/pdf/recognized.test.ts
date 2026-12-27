import { expect, test } from "bun:test";
import type { PageViewport } from "pdfjs-dist";
import type { Block, Word } from "tesseract.js";
import { toTextContent } from "./recognized";

const word = (text: string, x0: number, x1: number, confidence = 90) =>
  ({ text, confidence, bbox: { x0, x1, y0: 80, y1: 104 } }) as Word;

/** One line, 20 pixels high and standing at 100, in a picture with twice the size of its page. */
const page = (words: Word[]) =>
  [
    {
      paragraphs: [
        {
          lines: [
            {
              words,
              baseline: { x0: 0, y0: 100, x1: 400, y1: 100 },
              rowAttributes: { rowHeight: 20 },
            },
          ],
        },
      ],
    },
  ] as unknown as Block[];

const upright = {
  convertToPdfPoint: (x: number, y: number) => [x / 2, 500 - y / 2],
} as unknown as PageViewport;
const sideways = {
  convertToPdfPoint: (x: number, y: number) => [y / 2, x / 2],
} as unknown as PageViewport;

test("every word is placed on the page, up to the next one", () => {
  const words = [word("Işık", 40, 80), word("şehri", 90, 150)];
  expect(toTextContent(page(words), upright).items).toMatchObject([
    { str: "Işık ", width: 25, height: 10, transform: [10, 0, 0, 10, 20, 450], hasEOL: false },
    { str: "şehri", width: 30, height: 10, transform: [10, 0, 0, 10, 45, 450], hasEOL: true },
  ]);
});

test("words on a page stored sideways are turned too", () => {
  expect(toTextContent(page([word("Hi", 40, 80)]), sideways).items).toMatchObject([
    { width: 20, height: 10, transform: [0, 10, -10, 0, 50, 20] },
  ]);
});

test("specks taken for words are left out", () => {
  const words = [word("|", 10, 12, 20), word("Hi", 40, 80), word("~", 90, 95, 30)];
  expect(toTextContent(page(words), upright).items).toMatchObject([{ str: "Hi", hasEOL: true }]);
});
