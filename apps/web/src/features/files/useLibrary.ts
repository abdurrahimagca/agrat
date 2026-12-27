import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useOpenAccount } from "@/features/auth/device";
import { attach } from "./attachment";
import { type Entry, roots, sorted, withContents } from "./entries";
import {
  changeEntry,
  createEntry,
  deleteEntries,
  edits,
  listFiles,
} from "./storage";
import { useSync } from "./useSync";

export type NewEntry = {
  parent: string;
  kind: "note" | "folder" | "attachment";
  size?: number;
  mime?: string;
  name: string;
};

const changed = () => edits.dispatchEvent(new Event("changed"));

export function useLibrary() {
  const { t, i18n } = useTranslation("files");
  const account = useOpenAccount()!;
  const [files, setFiles] = useState<Entry[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [unreadable, setUnreadable] = useState(0);
  const [folded, setFolded] = useState<string[]>([]);
  const sync = useSync(account, state === "ready");
  const entries = useMemo(
    () => [
      ...roots.map((id): Entry => ({ id, kind: "folder", name: t(id) })),
      ...sorted(files, i18n.language),
    ],
    [files, t, i18n.language],
  );
  useEffect(() => {
    let generation = 0;
    function reload() {
      const index = ++generation;
      listFiles(account)
        .then((local) => {
          if (index !== generation) return;
          setFiles(local.entries);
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
    edits.addEventListener("changed", reload);
    return () => {
      generation++;
      clearTimeout(timer);
      edits.removeEventListener("received", received);
      edits.removeEventListener("changed", reload);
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
      changed();
      setFolded([]);
      return entry;
    },
    async change(id: string, change: { name?: string; parent?: string }) {
      await changeEntry(account, id, change);
      changed();
    },
    /** Also deletes what's in a folder. Returns the IDs of everything deleted. */
    async remove(id: string) {
      const ids = withContents(id, files);
      await deleteEntries(account.owner, ids);
      changed();
      return ids;
    },
  };
}

export type Library = ReturnType<typeof useLibrary>;
