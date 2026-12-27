export type Excerpt = { before: string; match: string; after: string };

/**
 * Text as it's compared: "İ", "I", "ı" and "i" are one letter, accents don't count, and neither
 * does how much space there is. `at` has the place each character came from.
 */
export function fold(text: string) {
  let folded = "";
  const at: number[] = [];
  let index = 0;
  for (const character of text) {
    const plain = character
      .normalize("NFKD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .replace(/\p{M}/gu, "")
      .replaceAll("ı", "i");
    for (const unit of /^\s+$/.test(plain) ? " " : plain) {
      if (unit === " " && folded.endsWith(" ")) continue;
      folded += unit;
      for (let i = 0; i < unit.length; i++) at.push(index);
    }
    index += character.length;
  }
  at.push(text.length);
  return { folded, at };
}

/** Where a text has the query, as places in the original text. */
export function findIn(text: string, query: string): [number, number][] {
  const wanted = fold(query.trim()).folded;
  if (!wanted) return [];
  const { folded, at } = fold(text);
  const found: [number, number][] = [];
  for (
    let start = folded.indexOf(wanted);
    start >= 0;
    start = folded.indexOf(wanted, start + wanted.length)
  )
    // All of "ﬁ", also when only its first letter was looked for.
    found.push([at[start], at.find((place) => place > at[start + wanted.length - 1])!]);
  return found;
}

const context = 40;

export function excerpt(text: string, [start, end]: [number, number]): Excerpt {
  const clean = (part: string) => part.replace(/\s+/g, " ");
  const from = Math.max(0, start - context);
  return {
    before: (from ? "…" : "") + clean(text.slice(from, start)),
    match: clean(text.slice(start, end)),
    after: clean(text.slice(end, end + context)),
  };
}
