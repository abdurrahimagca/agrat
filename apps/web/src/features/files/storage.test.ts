import "fake-indexeddb/auto";
import { expect, test } from "bun:test";
import { initSync } from "@/generated/files/agrat_files";
import type { OpenAccount } from "@/features/auth/device";
import { FileRecord, openFileKey } from "@/features/keys/file";
import { documentFrom, snapshot } from "./document";
import {
  createEntry,
  deleteEntries,
  getReading,
  getRow,
  insertRow,
  installRemote,
  listFiles,
  newRow,
  openNote,
  type OpenNote,
  putReading,
} from "./storage";

initSync({
  module: await Bun.file(
    new URL("../../generated/files/agrat_files_bg.wasm", import.meta.url),
  ).bytes(),
});

async function newAccount() {
  const key = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    false,
    ["wrapKey", "unwrapKey"],
  );
  return { owner: crypto.randomUUID(), key, version: 1 } as OpenAccount;
}

const note = { kind: "note", name: "Note", parent: "inbox" } as const;

async function read(account: OpenAccount, id: string) {
  const opened = await openNote(account, id);
  opened.close();
  return opened.text;
}

function write(open: OpenNote, text: string) {
  open.doc.getText("body").update(text);
  return open.save();
}

/** Installs an edit made on another device. */
async function receive(account: OpenAccount, id: string, text: string) {
  const row = await getRow(account.owner, id);
  using key = await openFileKey(id, account, row.locked);
  const doc = documentFrom(key.open(FileRecord.Content, 0, row.body), true);
  doc.getText("body").update(text);
  const revision = crypto.randomUUID();
  const body = key.seal(FileRecord.Content, 0, snapshot(doc));
  const base = { id, revision, generation: 1 };
  expect(await installRemote({ ...row, body, revision, base }, row)).toBe(true);
  doc.free();
}

test("an open note keeps saving after a sync replaces it", async () => {
  const account = await newAccount();
  const { id } = await createEntry(account, note, "middle");
  const editor = await openNote(account, id);
  expect(await write(editor, "middle!")).toBe("saved");
  await receive(account, id, "remote middle!");

  // The editor still shows its own text while the user keeps typing.
  expect(await write(editor, "middle!?")).toBe("merged");
  expect(await editor.refresh()).toBe(true);
  expect(editor.doc.getText("body").toString()).toBe("remote middle!?");
  const last = write(editor, "remote middle!?!");
  editor.close();
  expect(await last).toBe("saved");
  expect(await read(account, id)).toBe("remote middle!?!");
  expect((await getRow(account.owner, id)).base?.generation).toBe(1);
});

test("two tabs merge their edits", async () => {
  const account = await newAccount();
  const { id } = await createEntry(account, note, "text");
  const [a, b] = await Promise.all([openNote(account, id), openNote(account, id)]);
  expect(await write(a, "text A")).toBe("saved");
  expect(await write(b, "B text")).toBe("merged");
  a.close();
  b.close();
  expect(await read(account, id)).toBe("B text A");
});

test("an unrelated history is kept and the edit becomes a copy", async () => {
  const account = await newAccount();
  const { id } = await createEntry(account, note, "local");
  const editor = await openNote(account, id);
  const row = await getRow(account.owner, id);
  using key = await openFileKey(id, account, row.locked);
  const body = key.seal(FileRecord.Content, 0, new TextEncoder().encode("remote"));
  await installRemote({ ...row, body, revision: crypto.randomUUID() }, row);

  expect(await write(editor, "local edit")).toBe("conflict");
  expect(await editor.refresh()).toBe(false);
  await editor.saveCopy("Note (copy)", "conflict");
  editor.close();
  expect(await read(account, id)).toBe("remote");
  const { entries } = await listFiles(account);
  const copy = entries.find((entry) => entry.name === "Note (copy)")!;
  expect(copy.parent).toBe("inbox");
  expect(await read(account, copy.id)).toBe("local edit");
});

test("what reading leaves on the device goes away with the file", async () => {
  const account = await newAccount();
  const { id } = await createEntry(account, note);
  const place = new Uint8Array([1]);
  const text = new Uint8Array([2]);
  await putReading(account.owner, id, place);
  await putReading(account.owner, id, text, 3);
  expect(await getReading(account.owner, id)).toEqual(place);
  expect(await getReading(account.owner, id, 3)).toEqual(text);

  await deleteEntries(account.owner, [id]);
  // A page that was still being read then.
  await putReading(account.owner, id, text, 4);
  for (const index of [undefined, 3, 4])
    expect(await getReading(account.owner, id, index)).toBeUndefined();
});

test("an unreadable file doesn't hide the others", async () => {
  const account = await newAccount();
  const folder = await newRow(account, { ...note, kind: "folder" });
  folder.metadata[folder.metadata.length - 1] ^= 1;
  await insertRow(folder);
  const { id } = await createEntry(account, { ...note, parent: folder.id });
  expect(await listFiles(account)).toEqual({
    entries: [{ ...note, id, uploading: false }],
    unreadable: 1,
  });
});
