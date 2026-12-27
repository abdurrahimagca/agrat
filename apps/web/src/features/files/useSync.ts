import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { OpenAccount } from "@/features/auth/device";
import { useSession } from "@/features/auth/session";
import { edits } from "./storage";
import { syncFiles } from "./sync";

type Status = "syncing" | "synced" | "syncFailed" | "offline" | "pending";
const manual = () => edits.dispatchEvent(new Event("sync"));

export function useSync(account: OpenAccount, ready: boolean) {
  const { t } = useTranslation("files");
  const { refetch } = useSession();
  const [status, setStatus] = useState<Status>("syncing");
  const [conflict, setConflict] = useState(false);

  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    const { signal } = controller;
    const channel = new BroadcastChannel("agrat-files/" + account.owner);
    let running = false;
    let queued = false;
    let timer: number;

    function changed(id: string, copy: boolean) {
      if (signal.aborted) return;
      if (copy) setConflict(true);
      edits.dispatchEvent(new CustomEvent("received", { detail: id }));
    }
    channel.onmessage = (event) => changed(event.data.id, event.data.copy);

    function schedule(delay: number) {
      window.clearTimeout(timer);
      timer = window.setTimeout(run, delay);
    }
    function saved() {
      setStatus(navigator.onLine ? "pending" : "offline");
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
      setStatus("syncing");
      let retry = false;
      try {
        retry = await navigator.locks.request(
          "agrat-sync/" + account.owner,
          { signal },
          () =>
            syncFiles(account, signal, t("conflictCopy"), (id, copy) => {
              if (signal.aborted) return;
              changed(id, copy);
              channel.postMessage({ id, copy });
            }),
        );
        if (!signal.aborted) setStatus(queued || retry ? "pending" : "synced");
      } catch (error) {
        if (signal.aborted) return;
        const code = (error as { status?: number }).status;
        if (code === 401 || code === 412) void refetch();
        setStatus(navigator.onLine ? "syncFailed" : "offline");
      } finally {
        running = false;
        if (!signal.aborted) schedule(queued || retry ? 600 : 15000);
      }
    }

    edits.addEventListener("saved", saved, { signal });
    edits.addEventListener("sync", now, { signal });
    edits.addEventListener("conflict", () => setConflict(true), { signal });
    window.addEventListener("online", now, { signal });
    window.addEventListener("offline", now, { signal });
    window.addEventListener("focus", now, { signal });
    schedule(0);
    return () => {
      controller.abort();
      channel.close();
      window.clearTimeout(timer);
    };
  }, [account, ready, refetch, t]);

  return { status, manual, conflict, dismiss: () => setConflict(false) };
}
