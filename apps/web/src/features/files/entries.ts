export type Entry = {
  id: string;
  parent?: string;
  name: string;
  kind: "folder" | "note" | "attachment";
  /** What the browser said an uploaded file is. */
  mime?: string;
  /** The server doesn't have the whole file yet. */
  uploading?: boolean;
};

export type NewEntry = {
  parent: string;
  kind: Entry["kind"];
  size?: number;
  mime?: string;
  name: string;
};

/** Always there, on every device. They can't be renamed, moved or deleted. */
export const roots = ["inbox", "library"] as const;

export const isRoot = (id?: string) =>
  (roots as readonly (string | undefined)[]).includes(id);

/**
 * Brings files that can't be reached from a root back to the Inbox. Their folder
 * may have been deleted on another device, or two devices may have moved two folders
 * into each other. Every device has to come to the same answer.
 */
export function reachable(entries: Entry[]): Entry[] {
  const parents = new Map(entries.map(({ id, parent }) => [id, parent]));
  const inside = (id: string) => {
    const seen = new Set<string | undefined>();
    let parent = parents.get(id);
    while (parent !== id && parents.has(parent!) && !seen.has(parent)) {
      seen.add(parent);
      parent = parents.get(parent!);
    }
    return parent === id;
  };
  for (const id of [...parents.keys()].sort()) {
    const parent = parents.get(id);
    if (!isRoot(parent) && (!parents.has(parent!) || inside(id)))
      parents.set(id, "inbox");
  }
  return entries.map((entry) => ({ ...entry, parent: parents.get(entry.id) }));
}

/** The entry and everything in it. */
export function withContents(id: string, entries: Entry[]): string[] {
  return [
    id,
    ...entries
      .filter((entry) => entry.parent === id)
      .flatMap((entry) => withContents(entry.id, entries)),
  ];
}

export function sorted(entries: Entry[], language: string) {
  const { compare } = new Intl.Collator(language, { numeric: true });
  const file = ({ kind }: Entry) => Number(kind !== "folder");
  return [...entries].sort(
    (a, b) => file(a) - file(b) || compare(a.name, b.name),
  );
}
