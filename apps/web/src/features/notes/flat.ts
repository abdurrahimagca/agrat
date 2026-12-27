import type { LoroText } from "loro-crdt/base64";
import type { Node } from "prosemirror-model";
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

const isLow = (unit?: Unit) => !!unit && /[\uDC00-\uDFFF]/.test(unit[0]);

/** Writes only what an edit changed, so it merges with edits to other parts. */
export function toLoro(text: LoroText, note: Node) {
  const now = stored(text);
  const next = unitsOf(note);
  // An untouched new note.
  if (!now.length && next.length === 1 && !Object.keys(next[0][1]).length)
    return;
  const shorter = Math.min(now.length, next.length);
  let start = 0;
  while (start < shorter && now[start][0] === next[start][0]) start++;
  let same = 0;
  while (
    same < shorter - start &&
    now.at(-1 - same)![0] === next.at(-1 - same)![0]
  )
    same++;
  // Never cut an emoji in half.
  if (start && (isLow(now[start]) || isLow(next[start]))) start--;
  if (same && isLow(now[now.length - same])) same--;
  if (now.length - same > start) text.delete(start, now.length - same - start);
  if (next.length - same > start)
    text.insert(
      start,
      next
        .slice(start, next.length - same)
        .map(([character]) => character)
        .join(""),
    );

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
