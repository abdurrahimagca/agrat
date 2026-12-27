import { useState } from "react";
import { type Entry, sample } from "./sample";

export type NewEntry = {
  parent: string;
  kind: "note" | "folder";
  name: string;
};

/** Files and folders, and which folders are folded. */
export function useLibrary() {
  const [entries, setEntries] = useState(sample);
  const [folded, setFolded] = useState<string[]>([]);

  return {
    entries,
    folded,
    toggle: (id: string) =>
      setFolded(
        folded.includes(id)
          ? folded.filter((other) => other !== id)
          : [...folded, id],
      ),
    add(created: NewEntry): Entry {
      const entry = { ...created, id: crypto.randomUUID() };
      setEntries([...entries, entry]);
      // So the new one is in sight.
      setFolded([]);
      return entry;
    },
  };
}

export type Library = ReturnType<typeof useLibrary>;
