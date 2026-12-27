import type { OpenAccount } from "@/features/auth/device";
import i18n from "@/i18n";
import { useLibrary } from "./library";
import { type Copy, edits } from "./storage";
import { syncFiles } from "./sync";

export const syncNow = () => edits.dispatchEvent(new Event("sync"));

/** Keeps the files the same as on the server and in other tabs. Returns what stops it. */
export function startSync(account: OpenAccount, expired: () => void) {
  const set = useLibrary.setState;
  const controller = new AbortController();
  const { signal } = controller;
  const channel = new BroadcastChannel("agrat-files/" + account.owner);
  let running = false;
  let queued = false;
  let timer: number;

  function changed(id?: string, copy?: Copy) {
    if (copy) set({ copied: copy });
    edits.dispatchEvent(new CustomEvent("received", { detail: id }));
  }
  function progressed(id: string, percent: number) {
    set(({ progress }) => ({ progress: { ...progress, [id]: percent } }));
  }
  channel.onmessage = ({ data: { id, copy, percent } }) =>
    percent === undefined ? changed(id, copy) : progressed(id, percent);

  function schedule(delay: number) {
    window.clearTimeout(timer);
    timer = window.setTimeout(run, delay);
  }
  function saved() {
    set({ status: navigator.onLine ? "pending" : "offline" });
    queued = true;
    if (!running) schedule(600);
  }
  function now() {
    if (running) queued = true;
    else schedule(0);
  }
  async function run() {
    if (running || signal.aborted) return;
    running = true;
    queued = false;
    set({ status: "syncing" });
    let retry = false;
    try {
      retry = await navigator.locks.request(
        "agrat-sync/" + account.owner,
        { signal },
        () =>
          syncFiles(account, signal, i18n.t("files:conflictCopy"), {
            changed(id, copy) {
              if (signal.aborted) return;
              changed(id, copy);
              channel.postMessage({ id, copy });
            },
            progress(id, percent) {
              if (signal.aborted) return;
              progressed(id, percent);
              channel.postMessage({ id, percent });
            },
          }),
      );
      if (!signal.aborted) set({ status: queued || retry ? "pending" : "synced" });
    } catch (error) {
      if (signal.aborted) return;
      const code = (error as { status?: number }).status;
      if (code === 401 || code === 412) expired();
      set({ status: navigator.onLine ? "syncFailed" : "offline" });
    } finally {
      running = false;
      if (!signal.aborted) schedule(queued || retry ? 600 : 15000);
    }
  }

  edits.addEventListener("saved", saved, { signal });
  edits.addEventListener("sync", now, { signal });
  edits.addEventListener(
    "copied",
    (event) => set({ copied: (event as CustomEvent<Copy>).detail }),
    { signal },
  );
  // Other tabs show the same files.
  edits.addEventListener("changed", () => channel.postMessage({}), {
    signal,
  });
  window.addEventListener("online", now, { signal });
  window.addEventListener("offline", now, { signal });
  window.addEventListener("focus", now, { signal });
  schedule(0);
  return () => {
    controller.abort();
    channel.close();
    window.clearTimeout(timer);
  };
}
