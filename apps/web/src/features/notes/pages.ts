import type { Node } from "prosemirror-model";
import { Plugin, PluginKey } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";

/** Space between two pages. */
export const gap = 32;
const ratio = 1.414;

/** Blank space that moves the rest of the note to the next page. */
type Break = { position: number; height: number };
export type Layout = { pages: number; pageHeight: number };

const key = new PluginKey<DecorationSet>("pages");

function decorate(doc: Node, breaks: Break[]) {
  return DecorationSet.create(
    doc,
    breaks.map(({ position, height }) =>
      Decoration.widget(
        position,
        () => {
          const space = document.createElement("span");
          space.className = "page-break";
          space.contentEditable = "false";
          space.style.height = height + "px";
          return space;
        },
        // Text typed at the start of a page comes after the space.
        { side: -1, height, key: "page-break " + height, ignoreSelection: true },
      ),
    ),
  );
}

/** Finds where the pages end. Works on lines as shown, so a paragraph can span pages. */
function measure(view: EditorView, article: HTMLElement) {
  const { top: origin, width } = article.getBoundingClientRect();
  const { paddingTop, paddingBottom } = getComputedStyle(article);
  const pageHeight = Math.round(width * ratio);
  const first = parseFloat(paddingTop);
  const start = (page: number) => page * (pageHeight + gap) + first;
  const end = (page: number) =>
    page * (pageHeight + gap) + pageHeight - parseFloat(paddingBottom);

  const spaces = [
    ...view.dom.querySelectorAll<HTMLElement>(".page-break"),
  ].map((space) => space.getBoundingClientRect());
  /** Where it would be without the breaks there are now. */
  function natural(y: number) {
    let result = y - origin;
    for (const space of spaces) if (space.top < y - 0.5) result -= space.height;
    return result;
  }

  const breaks: Break[] = [];
  let page = 0;
  let shift = 0;
  const overflows = (bottom: number) => bottom + shift > end(page) + 0.5;
  function breakAt(position: number, top: number) {
    const height = start(page + 1) - (top + shift);
    breaks.push({ position, height });
    shift += height;
    page++;
  }

  view.state.doc.forEach((node, offset) => {
    const element = view.nodeDOM(offset) as HTMLElement;
    const box = element.getBoundingClientRect();
    const top = natural(box.top);
    if (!overflows(natural(box.bottom))) return;
    const lineHeight = parseFloat(getComputedStyle(element).lineHeight);
    const last = offset + 1 + node.content.size;
    const row = (position: number) => {
      const at = view.coordsAtPos(position, 1);
      const middle = natural((at.top + at.bottom) / 2);
      return { top: middle - lineHeight / 2, bottom: middle + lineHeight / 2 };
    };
    const firstRow = row(offset + 1);
    let from = offset + 1;
    while (overflows(row(last).bottom)) {
      // The first position on a row that doesn't fit.
      let to = last;
      while (from < to) {
        const middle = (from + to) >> 1;
        if (overflows(row(middle).bottom)) to = middle;
        else from = middle + 1;
      }
      const next = row(from);
      const isFirst = next.top < firstRow.top + 1;
      const nextTop = isFirst ? top : next.top;
      // A row taller than a page can't be helped.
      if (nextTop + shift < start(page) + 1) break;
      breakAt(isFirst ? offset : from, nextTop);
    }
  });
  return { breaks, layout: { pages: page + 1, pageHeight } };
}

/** Lays the note out on pages in the article, which is as wide as a page. */
export function pages(article: HTMLElement, onLayout: (layout: Layout) => void) {
  let last = "";
  function update(view: EditorView) {
    // Changing what's around a word being composed can end the composition.
    if (view.composing || !article.clientWidth) return;
    const { breaks, layout } = measure(view, article);
    const shown = key.getState(view.state)!.find();
    const isShown =
      shown.length === breaks.length &&
      shown.every(
        ({ from, spec }, index) =>
          from === breaks[index].position &&
          Math.abs(spec.height - breaks[index].height) < 0.5,
      );
    if (!isShown) view.dispatch(view.state.tr.setMeta(key, breaks));
    if (last === JSON.stringify(layout)) return;
    last = JSON.stringify(layout);
    onLayout(layout);
  }
  return new Plugin<DecorationSet>({
    key,
    state: {
      init: () => DecorationSet.empty,
      apply(tr, shown) {
        const breaks: Break[] | undefined = tr.getMeta(key);
        return breaks ? decorate(tr.doc, breaks) : shown.map(tr.mapping, tr.doc);
      },
    },
    props: { decorations: (state) => key.getState(state) },
    view(view) {
      const run = () => update(view);
      const composed = () => setTimeout(() => !view.isDestroyed && run());
      const resized = new ResizeObserver(run);
      // Also when the title above the text grows.
      resized.observe(article);
      if (view.dom.previousElementSibling)
        resized.observe(view.dom.previousElementSibling);
      view.dom.addEventListener("compositionend", composed);
      document.fonts.addEventListener("loadingdone", run);
      let laying = false;
      return {
        update(view, before) {
          if (laying || view.state.doc === before.doc) return;
          laying = true;
          try {
            update(view);
          } finally {
            laying = false;
          }
        },
        destroy() {
          resized.disconnect();
          document.fonts.removeEventListener("loadingdone", run);
        },
      };
    },
  });
}
