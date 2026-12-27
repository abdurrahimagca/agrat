import "fake-indexeddb/auto";
import { afterAll, beforeEach, expect, test } from "bun:test";
import type { SyncFile, SyncWrite } from "@agrat/api-client";
import { initSync } from "@/generated/files/agrat_files";
import type { OpenAccount } from "@/features/auth/device";
import {
  changeEntry,
  createEntry,
  deleteEntries,
  deleteLocalFiles,
  getRow,
  insertRow,
  listFiles,
  openNote,
  records,
  type Copy,
  type Row,
} from "./storage";
import { syncFiles } from "./sync";

initSync({
  module: await Bun.file(
    new URL("../../generated/files/agrat_files_bg.wasm", import.meta.url),
  ).bytes(),
});

/** Checks revisions like the API does. */
const server = new Map<string, SyncFile>();
let loseAnswers = false;
const realFetch = globalThis.fetch;
afterAll(() => {
  globalThis.fetch = realFetch;
});
globalThis.fetch = (async (url: string, init: RequestInit) => {
  const body = JSON.parse(init.body as string);
  if (url.endsWith("/list"))
    return Response.json([...server.values()].map((file) => file.head));
  if (url.endsWith("/read")) return Response.json(server.get(body.id));
  const { file, previous } = body as SyncWrite;
  const current = server.get(file.head.id)?.head;
  if (current?.revision !== file.head.revision) {
    if (
      current?.revision !== (previous ?? undefined) ||
      file.head.generation !== (current?.generation ?? 0) + 1
    )
      return new Response(null, { status: 409 });
    server.set(file.head.id, file);
  }
  if (loseAnswers) throw new TypeError("Connection lost");
  return new Response(null, { status: 204 });
}) as typeof fetch;

let account: OpenAccount;
let devices: Record<"a" | "b", Row[]>;
let current: "a" | "b";

beforeEach(async () => {
  server.clear();
  loseAnswers = false;
  const key = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    false,
    ["wrapKey", "unwrapKey"],
  );
  account = { owner: crypto.randomUUID(), key, version: 1 } as OpenAccount;
  devices = { a: [], b: [] };
  current = "a";
});

/** Swaps the local database, as if picking up the other device. */
async function on(device: "a" | "b") {
  devices[current] = await records(account.owner);
  await deleteLocalFiles(account.owner);
  for (const row of devices[device]) await insertRow(row);
  current = device;
}

async function sync() {
  const copies: Copy[] = [];
  const events = {
    changed: (_: string, copy?: Copy) => void (copy && copies.push(copy)),
    progress: () => {},
  };
  const { signal } = new AbortController();
  for (let tries = 0; await syncFiles(account, signal, "(copy)", events); tries++)
    if (tries > 5) throw new Error("Never settles");
  return copies;
}

async function edit(id: string, text: string) {
  const note = await openNote(account, id);
  note.doc.getText("body").update(text);
  const result = await note.save();
  note.close();
  return result;
}

async function files() {
  const { entries } = await listFiles(account);
  return Promise.all(
    entries.map(async ({ id, name, parent, kind }) => {
      if (kind !== "note") return { name, parent };
      const note = await openNote(account, id);
      note.close();
      return { name, parent, text: note.text };
    }),
  );
}

const note = { kind: "note", name: "Note", parent: "inbox" } as const;

/** A note with text, on both devices. */
async function shared() {
  const { id } = await createEntry(account, note);
  await edit(id, "text");
  await sync();
  await on("b");
  await sync();
  await on("a");
  return id;
}

test("a rename, a move and an edit on two devices all stay", async () => {
  const id = await shared();
  await changeEntry(account, id, { name: "Renamed" });
  await edit(id, "text A");
  await sync();
  await on("b");
  await changeEntry(account, id, { parent: "library" });
  await edit(id, "B text");
  expect(await sync()).toEqual([]);
  const result = [{ name: "Renamed", parent: "library", text: "B text A" }];
  expect(await files()).toEqual(result);
  await on("a");
  await sync();
  expect(await files()).toEqual(result);
});

test("a rename elsewhere doesn't undo a newer one", async () => {
  const id = await shared();
  await changeEntry(account, id, { name: "First" });
  await sync();
  await on("b");
  await sync();
  await changeEntry(account, id, { name: "Second" });
  await sync();
  await on("a");
  await edit(id, "text A");
  await sync();
  expect(await files()).toEqual([
    { name: "Second", parent: "inbox", text: "text A" },
  ]);
});

test("a deleted file stays deleted on every device", async () => {
  const id = await shared();
  await deleteEntries(account.owner, [id]);
  expect(await files()).toEqual([]);
  loseAnswers = true;
  await expect(sync()).rejects.toThrow("Connection lost");
  loseAnswers = false;
  await sync();
  await on("b");
  await changeEntry(account, id, { name: "Renamed" });
  expect(await sync()).toEqual([]);
  expect(await files()).toEqual([]);
  // Nothing readable is left behind.
  const row = await getRow(account.owner, id);
  expect([row.metadata.length, row.body.length]).toEqual([0, 0]);
  await on("a");
  await sync();
  expect(await files()).toEqual([]);
});

test("a delete doesn't take text it hadn't seen", async () => {
  const id = await shared();
  await deleteEntries(account.owner, [id]);
  await sync();
  await on("b");
  await edit(id, "text from B");
  expect(await sync()).toEqual(["kept"]);
  const kept = [{ name: "Note", parent: "inbox", text: "text from B" }];
  expect(await files()).toEqual(kept);
  await on("a");
  await sync();
  expect(await files()).toEqual(kept);
});

test("deleting an old version brings back the newer one", async () => {
  const id = await shared();
  await edit(id, "newer text");
  await sync();
  await on("b");
  await deleteEntries(account.owner, [id]);
  await sync();
  expect(await files()).toEqual([
    { name: "Note", parent: "inbox", text: "newer text" },
  ]);
});

test("a file that was never uploaded leaves nothing behind", async () => {
  const { id } = await createEntry(account, note);
  await deleteEntries(account.owner, [id]);
  expect(await records(account.owner)).toEqual([]);
  await sync();
  expect(server.size).toBe(0);
});

test("the server can't pass off a file as deleted", async () => {
  const id = await shared();
  await edit(id, "newer text");
  await sync();
  await on("b");
  const file = server.get(id)!;
  server.set(id, { ...file, payload: btoa("x".repeat(64)) });
  await expect(sync()).rejects.toThrow();
  server.delete(id);
  await expect(sync()).rejects.toThrow("Server missing a known revision");
  expect((await files())[0].text).toBe("text");
});

test("a new note can be renamed while it's open", async () => {
  const { id } = await createEntry(account, note);
  const open = await openNote(account, id);
  await changeEntry(account, id, { name: "Renamed" });
  open.doc.getText("body").update("typed");
  expect(await open.save()).toBe("saved");
  await deleteEntries(account.owner, [id]);
  open.doc.getText("body").update("typed more");
  expect(await open.save()).toBe("deleted");
  await open.saveCopy("Renamed", "kept");
  open.close();
  expect(await files()).toEqual([
    { name: "Renamed", parent: "inbox", text: "typed more" },
  ]);
});

test("notes edited for the first time on two devices still merge", async () => {
  const { id } = await createEntry(account, note);
  await sync();
  await on("b");
  await sync();
  await edit(id, "B");
  await on("a");
  await changeEntry(account, id, { name: "Renamed" });
  await edit(id, "A");
  await sync();
  await on("b");
  expect(await sync()).toEqual([]);
  const [merged] = await files();
  expect(merged.name).toBe("Renamed");
  expect([..."" + merged.text].sort().join("")).toBe("AB");
});
