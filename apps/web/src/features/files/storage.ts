import {
  createFileKey,
  FileRecord,
  openFileKey,
  type LockedFileKey,
} from "@/features/keys/file";
import type { OpenAccount } from "@/features/auth/device";
import { type Entry, reachable } from "./entries";
import type { NewEntry } from "./useLibrary";

import type { SyncHead } from "@agrat/api-client";

export type Row = {
  // Older local-only rows have neither field and upload on first sync.
  base?: SyncHead;
  sending?: SyncHead;
  /** The metadata at `base`, to tell which side renamed or moved the file. */
  synced?: Uint8Array;
  /** The metadata at `sending`. */
  sent?: Uint8Array;
  /** The text may have changed since `base`. */
  edited?: boolean;
  /** Only its key and revisions are left, to tell other devices. */
  deleted?: boolean;
  loro?: string;
  chunks?: number;
  owner: string;
  id: string;
  locked: LockedFileKey;
  metadata: Uint8Array;
  body: Uint8Array;
  revision: string;
};

const encode = new TextEncoder();
const decode = new TextDecoder("utf-8", { fatal: true });
let database: Promise<IDBDatabase> | undefined;

function connect() {
  return (database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("agrat", 2);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("chunks");
      if (request.result.objectStoreNames.contains("files")) return;
      const store = request.result.createObjectStore("files", {
        keyPath: ["owner", "id"],
      });
      store.createIndex("owner", "owner");
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        database = undefined;
      };
      db.onclose = () => {
        database = undefined;
      };
      resolve(db);
    };
    request.onerror = () => {
      database = undefined;
      reject(request.error);
    };
  }));
}

const chunksOf = (owner: string, id: string) =>
  IDBKeyRange.bound([owner, id], [owner, id, []]);

// Only report success once the write transaction commits.
function transaction<T>(
  db: IDBDatabase,
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
) {
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(["files", "chunks"], mode);
    tx.onabort = () => reject(tx.error ?? new Error("Conflicting edit"));
    const request = run(tx.objectStore("files"));
    tx.oncomplete = () => resolve(request.result);
  });
}

export async function records(owner: string): Promise<Row[]> {
  const db = await connect();
  return transaction(db, "readonly", (store) =>
    store.index("owner").getAll(owner),
  );
}

/** One damaged file must not hide the others, so unreadable ones are only counted. */
export async function listFiles(account: OpenAccount) {
  const rows = await records(account.owner);
  const entries: Entry[] = [];
  let unreadable = 0;
  for (const row of rows) {
    if (row.deleted) continue;
    try {
      using file = await openFileKey(row.id, account, row.locked);
      const metadata = file.open(FileRecord.Metadata, 0, row.metadata);
      const { name, kind, parent, mime } = JSON.parse(decode.decode(metadata));
      const uploading = kind === "attachment" && !row.base;
      entries.push({ id: row.id, name, kind, parent, mime, uploading });
    } catch {
      unreadable++;
    }
  }
  return { entries: reachable(entries), unreadable };
}

/** Notes start as plain text, or as a Loro snapshot when they copy another note. */
export async function newRow(
  account: OpenAccount,
  entry: NewEntry,
  body: string | Uint8Array = "",
) {
  const id = crypto.randomUUID();
  const created = await createFileKey(id, account);
  using file = created.file;
  const row: Row = {
    owner: account.owner,
    id,
    locked: created.locked,
    metadata: file.seal(
      FileRecord.Metadata,
      0,
      encode.encode(JSON.stringify(entry)),
    ),
    body: file.seal(
      FileRecord.Content,
      0,
      typeof body === "string" ? encode.encode(body) : body,
    ),
    loro: typeof body === "string" ? undefined : id,
    revision: crypto.randomUUID(),
  };
  return row;
}

export const edits = new EventTarget();

/** Why there is a new note: two versions, or an edit to a deleted one. */
export type Copy = "conflict" | "kept";

export async function createEntry(
  account: OpenAccount,
  entry: NewEntry,
  body?: string | Uint8Array,
) {
  const row = await newRow(account, entry, body);
  await insertRow(row);
  edits.dispatchEvent(new Event("saved"));
  return { ...entry, id: row.id };
}

/** Renames or moves a file. */
export async function changeEntry(
  account: OpenAccount,
  id: string,
  change: { name?: string; parent?: string },
) {
  using file = await openFileKey(
    id,
    account,
    (await getRow(account.owner, id)).locked,
  );
  const changed = await updateRow(account.owner, id, (row) => {
    if (!row || row.deleted) return;
    const entry = JSON.parse(
      decode.decode(file.open(FileRecord.Metadata, 0, row.metadata)),
    );
    const metadata = encode.encode(JSON.stringify({ ...entry, ...change }));
    return {
      ...row,
      metadata: file.seal(FileRecord.Metadata, 0, metadata),
      revision: crypto.randomUUID(),
    };
  });
  if (!changed) throw new Error("File was deleted");
  edits.dispatchEvent(new Event("saved"));
}

/** Deletes files on this device, and on the others with the next sync. */
export async function deleteEntries(owner: string, ids: string[]) {
  const db = await connect();
  await transaction(db, "readwrite", (store) => {
    const chunks = store.transaction.objectStore("chunks");
    for (const id of ids) {
      const request: IDBRequest<Row | undefined> = store.get([owner, id]);
      request.onsuccess = () => {
        const row = request.result;
        if (!row || row.deleted) return;
        chunks.delete(chunksOf(owner, id));
        // The server may have it even if its answer never arrived.
        if (row.base || row.sending) store.put(tombstone(row));
        else store.delete([owner, id]);
      };
    }
    return store.count();
  });
  edits.dispatchEvent(new Event("saved"));
}

function tombstone({ owner, id, locked, base, sending }: Row): Row {
  const nothing = new Uint8Array();
  return {
    owner,
    id,
    locked,
    base,
    sending,
    deleted: true,
    metadata: nothing,
    body: nothing,
    revision: crypto.randomUUID(),
  };
}

/**
 * What a save did. After "merged" the stored note has changes that this one
 * lacks, until it's refreshed. A conflict saved nothing, because the stored note has
 * another history. Neither did "deleted", when the note is gone.
 */
type Saved = "saved" | "merged" | "conflict" | "deleted";

export type OpenNote = Awaited<ReturnType<typeof openNote>>;

export async function openNote(account: OpenAccount, id: string) {
  const db = await connect();
  const key = [account.owner, id];
  const row: Row = await transaction(db, "readonly", (store) => store.get(key));
  const file = await openFileKey(id, account, row.locked);
  try {
    const { documentFrom, mergeSnapshots, snapshot } =
      await import("./document");
    const stored = file.open(FileRecord.Content, 0, row.body);
    const doc = documentFrom(stored, !!row.loro);
    const entry: NewEntry = JSON.parse(
      decode.decode(file.open(FileRecord.Metadata, 0, row.metadata)),
    );
    const bodyText = doc.getText("body");
    const text = row.loro ? bodyText.toString() : decode.decode(stored);
    // Plain text never changes before its first edit, so every device can use the ID.
    const loro = row.loro ?? id;
    const isUntouched = (current: Row) =>
      !row.loro &&
      !current.loro &&
      decode.decode(file.open(FileRecord.Content, 0, current.body)) === text;
    // The latest stored revision whose text is all in `doc`.
    let revision = row.revision;
    let saving = 0;
    let closed = false;
    function release() {
      if (!closed || saving) return;
      bodyText.free();
      doc.free();
      file[Symbol.dispose]();
    }
    return {
      text,
      doc,
      /** Brings in what others stored. False if it has another history or is gone. */
      async refresh() {
        const current = await getRow(account.owner, id);
        if (!current || current.deleted) return false;
        if (current.revision === revision || isUntouched(current)) return true;
        if (current.loro !== loro) return false;
        doc.import(file.open(FileRecord.Content, 0, current.body));
        revision = current.revision;
        return true;
      },
      /** Frees the keys once pending saves finish. */
      close() {
        closed = true;
        release();
      },
      /** Stores what `doc` holds by then. */
      async save(): Promise<Saved> {
        const next = crypto.randomUUID();
        let result = "saved" as Saved;
        saving++;
        try {
          await transaction(db, "readwrite", (store) => {
            const request = store.get(key);
            request.onsuccess = () => {
              try {
                const current: Row | undefined = request.result;
                if (!current || current.deleted) {
                  result = "deleted";
                  return;
                }
                let body: Uint8Array | undefined = snapshot(doc);
                if (current.revision !== revision && !isUntouched(current)) {
                  // Another tab or a sync got here first.
                  if (current.loro !== loro) {
                    result = "conflict";
                    return;
                  }
                  result = "merged";
                  body = mergeSnapshots(
                    file.open(FileRecord.Content, 0, current.body),
                    body,
                  );
                  if (!body) return;
                }
                store.put({
                  ...current,
                  loro,
                  edited: true,
                  body: file.seal(FileRecord.Content, 0, body),
                  revision: next,
                });
              } catch {
                store.transaction.abort();
              }
            };
            return request;
          });
          if (result === "saved") revision = next;
        } finally {
          saving--;
          release();
        }
        if (result === "saved" || result === "merged")
          edits.dispatchEvent(new Event("saved"));
        return result;
      },
      /** Saves it as a new note beside this one, or in place of a deleted one. */
      async saveCopy(name: string, reason: Copy) {
        await createEntry(account, { ...entry, name }, snapshot(doc));
        edits.dispatchEvent(new Event("changed"));
        edits.dispatchEvent(new CustomEvent("copied", { detail: reason }));
      },
    };
  } catch (error) {
    file[Symbol.dispose]();
    throw error;
  }
}

export async function insertRow(row: Row, parts: Uint8Array[] = []) {
  const db = await connect();
  // An import either commits all encrypted chunks with its metadata or none.
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(["files", "chunks"], "readwrite");
    tx.onabort = () => reject(tx.error);
    tx.oncomplete = () => resolve();
    tx.objectStore("files").add(row);
    parts.forEach((data, index) => tx.objectStore("chunks").add(data, [row.owner, row.id, index]));
  });
}

export async function getRow(owner: string, id: string): Promise<Row> {
  return transaction(await connect(), "readonly", (store) =>
    store.get([owner, id]),
  );
}

export async function chunk(
  owner: string,
  id: string,
  index: number,
  data?: Uint8Array,
): Promise<Uint8Array | undefined> {
  const db = await connect();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("chunks", data ? "readwrite" : "readonly");
    const store = tx.objectStore("chunks");
    const key = [owner, id, index];
    const request = data ? store.put(data, key) : store.get(key);
    tx.oncomplete = () => resolve(data ?? request.result);
    tx.onabort = () => reject(tx.error);
  });
}

/**
 * What reading a file leaves on this device: the place, and the text of scanned pages. It's
 * beside the file's chunks, so it's deleted with them.
 */
const readingKey = (owner: string, id: string, index?: number) =>
  index === undefined ? [owner, id, "place"] : [owner, id, "text", index];

export async function getReading(owner: string, id: string, index?: number) {
  const db = await connect();
  return new Promise<Uint8Array | undefined>((resolve, reject) => {
    const request = db
      .transaction("chunks")
      .objectStore("chunks")
      .get(readingKey(owner, id, index));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Does nothing if the file was deleted meanwhile. */
export async function putReading(
  owner: string,
  id: string,
  data: Uint8Array,
  index?: number,
) {
  const db = await connect();
  await transaction(db, "readwrite", (store) => {
    const request: IDBRequest<Row | undefined> = store.get([owner, id]);
    request.onsuccess = () => {
      if (!request.result || request.result.deleted) return;
      const chunks = store.transaction.objectStore("chunks");
      chunks.put(data, readingKey(owner, id, index));
    };
    return request;
  });
}

export async function deleteLocalFiles(owner: string) {
  const db = await connect();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("chunks", "readwrite");
    tx.objectStore("chunks").delete(IDBKeyRange.bound([owner], [owner, []]));
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
  await transaction(await connect(), "readwrite", (store) =>
    store.delete(IDBKeyRange.bound([owner], [owner, []])),
  );
}

// Read and compare in the same transaction as the write. Never hold IndexedDB
// open across a network request or a Web Crypto operation.
async function updateRow(
  owner: string,
  id: string,
  update: (row?: Row) => Row | undefined,
  copy?: Row,
) {
  const db = await connect();
  let applied = false;
  await transaction(db, "readwrite", (store) => {
    const request = store.get([owner, id]);
    request.onsuccess = () => {
      const next = update(request.result);
      if (!next) return;
      if (copy) store.add(copy);
      if (next.deleted)
        store.transaction.objectStore("chunks").delete(chunksOf(owner, id));
      store.put(next);
      applied = true;
    };
    return request;
  });
  return applied;
}

export function markSending(row: Row, sending: SyncHead) {
  return updateRow(row.owner, row.id, (current) =>
    current?.revision === row.revision &&
    current.base?.revision === row.base?.revision
      ? { ...current, sending, sent: current.metadata }
      : undefined,
  );
}

export function acknowledge(row: Row, head: SyncHead) {
  return updateRow(row.owner, row.id, (current) =>
    current?.sending?.revision === head.revision
      ? {
          ...current,
          base: head,
          synced: current.sent,
          sending: undefined,
          sent: undefined,
          edited: current.edited && current.revision !== head.revision,
        }
      : undefined,
  );
}

export function installRemote(remote: Row, expected?: Row, copy?: Row) {
  return updateRow(
    remote.owner,
    remote.id,
    (current) =>
      current?.revision === expected?.revision &&
      current?.base?.revision === expected?.base?.revision
        ? remote
        : undefined,
    copy,
  );
}
