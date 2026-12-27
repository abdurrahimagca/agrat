import { type Excerpt, excerpt, findIn } from "../find";

type Match = { range: Range; excerpt: Excerpt };
type MakeRange = (startNode: number, start: number, endNode: number, end: number) => Range;
type TextWalker = (
  document: Document,
  find: (texts: string[], makeRange: MakeRange) => Iterable<Match>,
) => Iterable<Match>;

/** Turns places in the joined text into which text they're in and how far. */
export function* matchesIn(texts: string[], query: string) {
  const text = texts.join("");
  let node = 0;
  let before = 0;
  for (const [start, end] of findIn(text, query)) {
    while (before + texts[node].length <= start) before += texts[node++].length;
    const from = [node, start - before] as const;
    while (before + texts[node].length < end) before += texts[node++].length;
    yield { at: [...from, node, end - before] as const, excerpt: excerpt(text, [start, end]) };
  }
}

/**
 * Takes the place of foliate-js's own search (see `engines.ts`), so books are searched like
 * PDFs: "isik" finds "ışık".
 */
export const searchMatcher = (walk: TextWalker) => (document: Document, query: string) =>
  walk(document, function* (texts, makeRange) {
    for (const { at, excerpt } of matchesIn(texts, query))
      yield { range: makeRange(...at), excerpt };
  });
