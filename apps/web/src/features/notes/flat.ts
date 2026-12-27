import type { Frontiers, LoroDoc, LoroText } from "loro-crdt/base64";
import type { Node } from "prosemirror-model";
import type { Transaction } from "prosemirror-state";
import { lineLabels, marks } from "@/features/files/document";
import { line, mark, plain, schema } from "./schema";

// A note is stored as one continuous text. Each line ends in a line break, and that
// character carries the line's labels. So a heading made on one device and words typed
// into the same line on another both stay.

type Labels = Record<string, unknown>;
/** One UTF-16 unit with its own labels. */
type Unit = [character: string, labels: Labels];

function unitsOf(note: Node) {
  const units: Unit[] = [];
  note.forEach((row) => {
    row.forEach((text) => {
      const labels = Object.fromEntries(
        text.marks.map(({ type }) => [type.name, true]),
      );
      for (const character of text.text!.split(""))
        units.push([character, labels]);
    });
    const changed = lineLabels.filter((name) => row.attrs[name] !== plain[name]);
    units.push([
      "\n",
      Object.fromEntries(changed.map((name) => [name, row.attrs[name]])),
    ]);
  });
  return units;
}

type Delta = { insert: string; attributes?: Labels }[];
const stored = (text: LoroText): Unit[] =>
  (text.toDelta() as Delta).flatMap(({ insert, attributes = {} }) =>
    insert.split("").map((character): Unit => [character, attributes]),
  );

export function fromLoro(text: LoroText): Node {
  const lines: Node[] = [];
  let row: Node[] = [];
  function end(labels: Labels = {}) {
    // Removed labels are null.
    const attrs = lineLabels.map((name) => [name, labels[name] ?? plain[name]]);
    lines.push(line(Object.fromEntries(attrs), row));
    row = [];
  }
  for (const { insert, attributes = {} } of text.toDelta() as Delta)
    for (const part of insert.split(/(\n)/)) {
      if (part === "\n") end(attributes);
      else if (part)
        row.push(
          schema.text(
            part,
            marks.filter((name) => attributes[name]).map(mark),
          ),
        );
    }
  if (row.length || !lines.length) end();
  return schema.node("doc", null, lines);
}

const isLow = (text: string, at: number) => /[\uDC00-\uDFFF]/.test(text.charAt(at));

/** Writes one replacement, without the characters that stay. Returns the text it makes. */
function replace(text: LoroText, now: string, from: number, to: number, by: string) {
  const next = now.slice(0, from) + by + now.slice(to);
  let end = from + by.length;
  while (from < Math.min(to, end) && now[from] === next[from]) from++;
  while (to > from && end > from && now[to - 1] === next[end - 1]) {
    to--;
    end--;
  }
  // Never cut an emoji in half.
  if (from && (isLow(now, from) || isLow(next, from))) from--;
  if (isLow(now, to)) {
    to++;
    end++;
  }
  if (to > from) text.delete(from, to - from);
  if (end > from) text.insert(from, next.slice(from, end));
  return next;
}

/** How many characters of the stored text come before a position. */
export function toOffset(note: Node, position: number) {
  // Each line takes one place more in the editor: its start.
  const place = note.resolve(position);
  return position - place.index(0) - place.depth;
}

export function toPosition(note: Node, offset: number) {
  let position = 0;
  for (const row of note.children) {
    if (offset <= row.content.size) return position + 1 + offset;
    offset -= row.content.size + 1;
    position += row.nodeSize;
  }
  return Math.max(1, position - 1);
}

const textOf = (note: Node) =>
  note.children.map((row) => row.textContent + "\n").join("");

/**
 * Writes an edit where it happened, so it merges with edits to other parts. Comparing the
 * text before and after couldn't tell which of two equal lines is gone.
 */
export function toLoro(text: LoroText, { docs, doc: note, steps }: Transaction) {
  let now = text.toString();
  // A new note, or one from before lines ended like this.
  if (!now.endsWith("\n")) {
    text.insert(now.length, "\n");
    now += "\n";
  }
  steps.forEach((step, index) => {
    const before = docs[index];
    const after = docs[index + 1] ?? note;
    const written = textOf(after);
    const changes: [from: number, to: number, by: string][] = [];
    step.getMap().forEach((from, to, start, end) =>
      changes.push([
        toOffset(before, from),
        toOffset(before, to),
        written.slice(toOffset(after, start), toOffset(after, end)),
      ]),
    );
    // From the end, so the places of the others stay right.
    for (const change of changes.reverse()) now = replace(text, now, ...change);
  });

  const next = unitsOf(note);
  const got = stored(text);
  for (const name of [...marks, ...lineLabels]) {
    const want = (index: number) => next[index][1][name] ?? null;
    const isDone = (index: number) => (got[index][1][name] ?? null) === want(index);
    for (let from = 0; from < next.length; ) {
      if (isDone(from)) {
        from++;
        continue;
      }
      const value = want(from);
      let end = from + 1;
      while (end < next.length && want(end) === value && !isDone(end)) end++;
      if (value === null) text.unmark({ start: from, end }, name);
      else text.mark({ start: from, end }, name, value as string);
      from = end;
    }
  }
}

/** Where the characters of a text went since then. With `after`, those behind an insertion move. */
export function movesSince(text: LoroText, doc: LoroDoc, then: Frontiers, after: boolean) {
  const [change] = doc.diff(then, doc.frontiers(), false).filter(([id]) => id === text.id);
  const delta = change?.[1].type === "text" ? change[1].diff : [];
  return (offset: number) => {
    let at = 0;
    for (const { retain, insert, delete: gone } of delta) {
      if (at > offset || (at === offset && !(insert && after))) break;
      if (retain) at += retain;
      else if (insert) {
        at += insert.length;
        offset += insert.length;
      } else if (gone) offset = Math.max(at, offset - gone);
    }
    return offset;
  };
}
