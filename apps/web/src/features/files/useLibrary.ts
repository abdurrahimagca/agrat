import { attach } from "./attachment";
import { useEffect, useState } from "react";
import { useOpenAccount } from "@/features/auth/device";
import { type Entry, sample } from "./sample";
import { useSync } from "./useSync";
import { createEntry, edits, listFiles } from "./storage";

export type NewEntry = {
  parent: string;
  kind: "note" | "folder" | "attachment";
  size?: number;
  mime?: string;
  name: string;
};

export function useLibrary() {
  const account = useOpenAccount()!;
  const [entries, setEntries] = useState(sample);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [unreadable, setUnreadable] = useState(0);
  const [folded, setFolded] = useState<string[]>([]);
  const sync = useSync(account, state === "ready");
  useEffect(() => {
    let generation = 0;
    function reload() {
      const index = ++generation;
      listFiles(account)
        .then((local) => {
          if (index !== generation) return;
          setEntries([...sample, ...local.entries]);
          setUnreadable(local.unreadable);
          setState("ready");
        })
        .catch(() => {
          if (index === generation) setState("failed");
        });
    }
    reload();
    // A new device may receive many snapshots in quick succession.
    let timer: number;
    function received() {
      clearTimeout(timer);
      timer = window.setTimeout(reload, 100);
    }
    edits.addEventListener("received", received);
    edits.addEventListener("created", reload);
    return () => {
      generation++;
      clearTimeout(timer);
      edits.removeEventListener("received", received);
      edits.removeEventListener("created", reload);
    };
  }, [account]);

  return {
    sync,
    entries,
    unreadable,
    state,
    folded,
    toggle: (id: string) =>
      setFolded(
        folded.includes(id)
          ? folded.filter((other) => other !== id)
          : [...folded, id],
      ),
    async add(created: NewEntry, upload?: File): Promise<Entry> {
      const entry = upload
        ? await attach(account, created, upload)
        : await createEntry(account, created);
      edits.dispatchEvent(new Event("created"));
      setFolded([]);
      return entry;
    },
  };
}

export type Library = ReturnType<typeof useLibrary>;
