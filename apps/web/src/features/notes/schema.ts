import { type Attrs, type Mark, type Node, Schema } from "prosemirror-model";
import { lineLabels, marks } from "@/features/files/document";

export type Kind =
  | "text"
  | "heading"
  | "subheading"
  | "bullet"
  | "number"
  | "task"
  | "divider";
export type MarkName = (typeof marks)[number];
export type Line = { kind: Kind; indent: number; checked: boolean };

export const plain: Line = { kind: "text", indent: 0, checked: false };
export const maxIndent = 4;
export const isList = (kind: Kind) =>
  kind === "bullet" || kind === "number" || kind === "task";

const markTags: Record<MarkName, string> = {
  bold: "strong",
  italic: "em",
  code: "code",
  highlight: "mark",
};
const pasted: Record<MarkName, string[]> = {
  bold: ["b", "strong"],
  italic: ["i", "em"],
  code: ["code"],
  highlight: ["mark"],
};

/** What a list item from another app is. */
function item(element: HTMLElement): Attrs {
  let indent = -1;
  for (
    let list = element.closest("ul, ol");
    list;
    list = list.parentElement?.closest("ul, ol") ?? null
  )
    indent++;
  const box = element.querySelector<HTMLInputElement>("input[type=checkbox]");
  const kind = box
    ? "task"
    : element.parentElement?.tagName === "OL"
      ? "number"
      : "bullet";
  return {
    kind,
    indent: Math.min(Math.max(indent, 0), maxIndent),
    checked: !!box?.hasAttribute("checked"),
  };
}

/**
 * A note is a list of lines, like it's stored. A heading or list item is a line with
 * another label, so changing one never moves its text.
 */
export const schema = new Schema({
  nodes: {
    doc: { content: "line+" },
    line: {
      content: "text*",
      attrs: Object.fromEntries(
        lineLabels.map((name) => [name, { default: plain[name] }]),
      ),
      toDOM: ({ attrs }) => [
        { heading: "h2", subheading: "h3" }[attrs.kind as string] ?? "p",
        lineAttributes(attrs),
        0,
      ],
      parseDOM: [
        {
          tag: "[data-kind]",
          getAttrs: ({ dataset }) => ({
            kind: Object.hasOwn(kinds, dataset.kind!) ? dataset.kind : "text",
            indent: Math.min(Number(dataset.indent) || 0, maxIndent),
            checked: dataset.checked === "true",
          }),
        },
        ...["h1", "h2"].map((tag) => ({ tag, attrs: { kind: "heading" } })),
        ...["h3", "h4", "h5", "h6"].map((tag) => ({
          tag,
          attrs: { kind: "subheading" },
        })),
        { tag: "pre", preserveWhitespace: "full" },
        // Until there are tables, each cell is a line.
        { tag: "td:not(:has(p, div)), th:not(:has(p, div))" },
        { tag: "hr", attrs: { kind: "divider" } },
        {
          tag: "li",
          getAttrs: (element) =>
            // Its paragraph becomes the line.
            element.querySelector(":scope > p") ? false : item(element),
        },
        {
          tag: "p",
          getAttrs: (element) =>
            element.parentElement?.tagName === "LI" &&
            !element.previousElementSibling?.matches("p")
              ? item(element.parentElement)
              : null,
        },
      ],
    },
    text: {},
  },
  marks: Object.fromEntries(
    marks.map((name) => [
      name,
      {
        toDOM: () => [markTags[name], 0],
        parseDOM: pasted[name].map((tag) => ({ tag })),
      },
    ]),
  ),
});

const kinds: Record<Kind, true> = {
  text: true,
  heading: true,
  subheading: true,
  bullet: true,
  number: true,
  task: true,
  divider: true,
};

/** An unknown kind, from a newer version of the app, looks like text and is kept. */
export function lineAttributes({ kind, indent, checked }: Attrs) {
  return {
    "data-kind": kind,
    ...(indent ? { "data-indent": String(indent) } : {}),
    ...(checked ? { "data-checked": "true" } : {}),
  };
}

export const line = (attrs?: Partial<Line> | null, content?: Node[]) =>
  schema.node("line", attrs, content);
export const mark = (name: MarkName): Mark => schema.mark(name);
