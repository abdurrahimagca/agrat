import { findIn } from "../find";

/** Paints text in the pages without touching them. Older browsers go to a match but don't mark it. */
const paint = (name: string, ranges: Range[]) => {
  if (!("highlights" in CSS)) return;
  if (ranges.length) CSS.highlights.set(name, new Highlight(...ranges));
  else CSS.highlights.delete(name);
};

/** The text of a page as it's shown, like `pageString` makes it, with where each part comes from. */
function textIn(layer: Element) {
  const parts: { node: Text; start: number }[] = [];
  let text = "";
  const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node instanceof Text) {
      parts.push({ node, start: text.length });
      text += node.data;
    } else if (node.nodeName === "BR") text += " ";
  }
  function rangeOf([start, end]: [number, number]) {
    const at = (place: number) => parts.findLast((part) => part.start <= place)!;
    const first = at(start);
    // The last character, so it doesn't end at the start of the next part.
    const last = at(end - 1);
    const range = new Range();
    range.setStart(first.node, Math.min(start - first.start, first.node.length));
    range.setEnd(last.node, Math.min(end - last.start, last.node.length));
    return range;
  }
  return { text, rangeOf };
}

/** Marks what a search found in the pages that are drawn. Returns the chosen match, if it's among them. */
export function markFound(pages: Element, query: string, chosen?: { page: number; nth: number }) {
  const all: Range[] = [];
  let current: Range | undefined;
  for (const page of query ? pages.querySelectorAll(".page") : []) {
    const layer = page.querySelector(".textLayer");
    if (!layer) continue;
    const { text, rangeOf } = textIn(layer);
    const ranges = findIn(text, query).map(rangeOf);
    if (Number(page.getAttribute("data-page-number")) === chosen?.page)
      current = ranges[Math.min(chosen.nth, ranges.length - 1)];
    all.push(...ranges.filter((range) => range !== current));
  }
  paint("found", all);
  paint("found-now", current ? [current] : []);
  return current;
}
