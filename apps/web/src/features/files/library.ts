import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { create } from "zustand";
import type { OpenAccount } from "@/features/auth/device";
import { attach } from "./attachment";
import type { Action } from "./EntryActions";
import { type Entry, type NewEntry, roots, sorted, withContents } from "./entries";
import { closeDrawer } from "./layout";
import {
  changeEntry,
  type Copy,
  createEntry,
  deleteEntries,
  edits,
  listFiles,
} from "./storage";
import { startSync } from "./syncing";

type Library = {
  files: Entry[];
  state: "loading" | "ready" | "failed";
  /** How many files can't be decrypted. */
  unreadable: number;
  /** Folders that don't show what's in them. */
  folded: string[];
  status: "syncing" | "synced" | "syncFailed" | "offline" | "pending";
  /** Why there's a new copy of a note. */
  copied?: Copy;
  /** How much of each file is uploaded, in percent. */
  progress: Record<string, number>;
  /** The open dialogs. */
  creating: boolean;
  action?: Action;
};

/** The files of the open account. Names are secret, so none of this is kept in the browser. */
export const useLibrary = create<Library>()(() => ({
  files: [],
  state: "loading",
  unreadable: 0,
  folded: [],
  status: "syncing",
  progress: {},
  creating: false,
}));

let account: OpenAccount;
const changed = () => edits.dispatchEvent(new Event("changed"));

/**
 * Shows an account's files and keeps them in sync. `expired` hears that the server wants
 * another sign-in. Returns what stops it and forgets the files.
 */
export function openLibrary(opened: OpenAccount, expired: () => void) {
  account = opened;
  let latest = 0;
  let stopSync: (() => void) | undefined;
  let timer: number;
  const stop = new AbortController();
  const { signal } = stop;

  async function reload() {
    const index = ++latest;
    try {
      const { entries: files, unreadable } = await listFiles(opened);
      if (signal.aborted || index !== latest) return;
      useLibrary.setState({ files, unreadable, state: "ready" });
      stopSync ??= startSync(opened, expired);
    } catch {
      if (!signal.aborted && index === latest) useLibrary.setState({ state: "failed" });
    }
  }
  // A new device may receive many snapshots in quick succession.
  function received() {
    clearTimeout(timer);
    timer = window.setTimeout(reload, 100);
  }
  edits.addEventListener("received", received, { signal });
  edits.addEventListener("changed", reload, { signal });
  void reload();

  return () => {
    stop.abort();
    clearTimeout(timer);
    stopSync?.();
    // It may be where someone signed out.
    closeDrawer();
    useLibrary.setState(useLibrary.getInitialState(), true);
  };
}

/** Everything in the sidebar, in its order. */
export function useEntries() {
  const { t, i18n } = useTranslation("files");
  const files = useLibrary(({ files }) => files);
  return useMemo(
    () => [
      ...roots.map((id): Entry => ({ id, kind: "folder", name: t(id) })),
      ...sorted(files, i18n.language),
    ],
    [files, t, i18n.language],
  );
}

export async function addEntry(created: NewEntry, upload?: File): Promise<Entry> {
  const entry = upload
    ? await attach(account, created, upload)
    : await createEntry(account, created);
  changed();
  useLibrary.setState({ folded: [] });
  return entry;
}

export async function updateEntry(id: string, change: { name?: string; parent?: string }) {
  await changeEntry(account, id, change);
  changed();
}

/** Also deletes what's in a folder. Returns the IDs of everything deleted. */
export async function removeEntry(id: string) {
  const ids = withContents(id, useLibrary.getState().files);
  await deleteEntries(account.owner, ids);
  changed();
  return ids;
}

export const toggleFolder = (id: string) =>
  useLibrary.setState(({ folded }) => ({
    folded: folded.includes(id) ? folded.filter((other) => other !== id) : [...folded, id],
  }));

export function showNew() {
  closeDrawer();
  useLibrary.setState({ creating: true });
}
/** Asks for a new name or folder, or whether to delete it. */
export function act(action: Action) {
  closeDrawer();
  useLibrary.setState({ action });
}
