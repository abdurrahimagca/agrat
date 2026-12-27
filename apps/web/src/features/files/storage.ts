import {
  createFileKey,
  FileRecord,
  openFileKey,
  type LockedFileKey,
} from "@/features/keys/file";
import type { OpenAccount } from "@/features/auth/device";
import type { Entry } from "./sample";
import type { NewEntry } from "./useLibrary";

import type { SyncHead } from "@agrat/api-client";

export type Row = {
  // Older local-only rows have neither field and upload on first sync.
  base?: SyncHead;
  sending?: SyncHead;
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

// Only report success once the write transaction commits.
function transaction<T>(
  db: IDBDatabase,
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
) {
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction("files", mode);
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

export async function listFiles(account: OpenAccount) {
  const rows = await records(account.owner);
  const entries: Entry[] = [];
  for (const row of rows) {
    using file = await openFileKey(row.id, account, row.locked);
    const metadata = file.open(FileRecord.Metadata, 0, row.metadata);
    const { name, kind, parent } = JSON.parse(decode.decode(metadata));
    entries.push({ id: row.id, name, kind, parent });
  }
  return entries;
}

export async function newRow(account: OpenAccount, entry: NewEntry, text = "") {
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
    body: file.seal(FileRecord.Content, 0, encode.encode(text)),
    revision: crypto.randomUUID(),
  };
  return row;
}

export const edits = new EventTarget();

export async function createEntry(account: OpenAccount, entry: NewEntry) {
  const row = await newRow(account, entry);
  await insertRow(row);
  edits.dispatchEvent(new Event("saved"));
  return { ...entry, id: row.id };
}

export async function openNote(account: OpenAccount, id: string) {
  const db = await connect();
  const key = [account.owner, id];
  const row: Row = await transaction(db, "readonly", (store) => store.get(key));
  const file = await openFileKey(id, account, row.locked);
  try {
    const { documentFrom, snapshot } = await import("./document");
    const doc = documentFrom(
      file.open(FileRecord.Content, 0, row.body),
      !!row.loro,
    );
    const bodyText = doc.getText("body");
    const text = bodyText.toString();
    const loro = row.loro ?? row.revision;
    let revision = row.revision;
    return {
      text,
      close: () => {
        bodyText.free();
        doc.free();
        file[Symbol.dispose]();
      },
      save(text: string) {
        // Seal synchronously. Even if the editor closes immediately, the transaction
        // already owns the ciphertext and no longer needs the key.
        bodyText.update(text);
        const body = file.seal(FileRecord.Content, 0, snapshot(doc));
        const next = crypto.randomUUID();
        return transaction(db, "readwrite", (store) => {
          const request = store.get(key);
          request.onsuccess = () => {
            // Transactions run in request order. Never overwrite another tab's work.
            if (request.result?.revision !== revision)
              return store.transaction.abort();
            store.put({ ...request.result, loro, body, revision: next });
          };
          return request;
        }).then(() => {
          revision = next;
          edits.dispatchEvent(new Event("saved"));
        });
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
      ? { ...current, sending }
      : undefined,
  );
}

export function acknowledge(row: Row, head: SyncHead) {
  return updateRow(row.owner, row.id, (current) =>
    current?.sending?.revision === head.revision
      ? { ...current, base: head, sending: undefined }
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
