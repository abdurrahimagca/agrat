import { base64, bytes } from "./encoding";
import { count, downloadParts, uploadParts } from "./attachment";
import { maxTransfer, timeoutFor, type RequestOptions } from "./timeout";
import {
  listSyncFiles,
  readSyncFile,
  writeSyncFile,
  type SyncFile,
  type SyncHead,
} from "@agrat/api-client";
import type { OpenAccount } from "@/features/auth/device";
import { FileRecord, openFileKey } from "@/features/keys/file";
import {
  acknowledge,
  installRemote,
  markSending,
  newRow,
  records,
  type Row,
} from "./storage";
import type { NewEntry } from "./useLibrary";

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });

async function contents(
  key: Awaited<ReturnType<typeof openFileKey>>,
  row: Row,
) {
  const entry: NewEntry = JSON.parse(
    decoder.decode(key.open(FileRecord.Metadata, 0, row.metadata)),
  );
  const raw = key.open(FileRecord.Content, 0, row.body);
  if (row.loro) {
    const { documentFrom } = await import("./document");
    const doc = documentFrom(raw, true);
    try {
      return {
        entry,
        text: doc.getText("body").toString(),
        origin: row.loro,
        snapshot: base64(raw),
      };
    } finally {
      doc.free();
    }
  }
  return { entry, text: decoder.decode(raw) };
}

// Record 1 is the wire snapshot. Encrypt the revision with the content so
// relabelling old ciphertext as a newer revision fails on the receiving device.
async function pack(account: OpenAccount, row: Row): Promise<SyncFile> {
  const head = {
    id: row.id,
    revision: row.revision,
    generation: (row.base?.generation ?? 0) + 1,
  };
  using key = await openFileKey(row.id, account, row.locked);
  const data = await contents(key, row);
  const payload = key.seal(
    FileRecord.Content,
    1,
    encoder.encode(JSON.stringify({ ...head, ...data })),
  );
  if (payload.length > 4194304) throw new Error("Snapshot too large");
  return {
    head,
    locked_key: base64(row.locked.bytes),
    payload: base64(payload),
  };
}

async function unpack(
  account: OpenAccount,
  expected: SyncHead,
  file: SyncFile,
  options: RequestOptions,
): Promise<Row> {
  const { head } = file;
  if (
    head.id !== expected.id ||
    head.generation !== expected.generation ||
    head.revision !== expected.revision
  )
    throw new Error("Changed during download");
  const locked = {
    accountKeyVersion: account.version,
    bytes: bytes(file.locked_key),
  };
  using key = await openFileKey(head.id, account, locked);
  const data = JSON.parse(
    decoder.decode(key.open(FileRecord.Content, 1, bytes(file.payload))),
  );
  const { entry, text } = data;
  if (
    data.id !== head.id ||
    data.revision !== head.revision ||
    data.generation !== head.generation ||
    typeof text !== "string" ||
    typeof entry?.name !== "string" ||
    typeof entry.parent !== "string" ||
    !["note", "folder", "attachment"].includes(entry.kind)
  )
    throw new Error("Invalid snapshot");
  let body: Uint8Array = encoder.encode(text);
  if (data.snapshot !== undefined) {
    if (
      entry.kind !== "note" ||
      typeof data.origin !== "string" ||
      !data.origin
    )
      throw new Error("Invalid note");
    body = bytes(data.snapshot);
    const { documentFrom } = await import("./document");
    const doc = documentFrom(body, true);
    try {
      if (doc.getText("body").toString() !== text)
        throw new Error("Invalid note snapshot");
    } finally {
      doc.free();
    }
  }
  const row: Row = {
    loro: data.snapshot ? data.origin : undefined,
    id: head.id,
    owner: account.owner,
    revision: head.revision,
    base: head,
    locked,
    metadata: key.seal(
      FileRecord.Metadata,
      0,
      encoder.encode(JSON.stringify(entry)),
    ),
    body: key.seal(FileRecord.Content, 0, body),
  };
  if (entry.kind === "attachment") {
    row.chunks = count(entry.size);
    await downloadParts(account, row, entry.size, options);
  }
  return row;
}

export async function syncFiles(
  account: OpenAccount,
  signal: AbortSignal,
  conflict: string,
  changed: (id: string, copy: boolean) => void,
) {
  const scope = { owner: account.owner, account_key_version: account.version };
  const options: RequestOptions = (transfer) => ({
    signal: AbortSignal.any([
      signal,
      AbortSignal.timeout(timeoutFor(transfer)),
    ]),
  });
  const local = new Map(
    (await records(account.owner)).map((row) => [row.id, row]),
  );
  const { data } = await listSyncFiles(scope, options());
  const heads = new Map(data.map((head) => [head.id, head]));
  let retry = false;
  let failure: unknown;

  async function reconcile(id: string) {
    const row = local.get(id);
    const remote = heads.get(id);
    if (
      row?.base &&
      (!remote ||
        remote.generation < row.base.generation ||
        (remote.generation === row.base.generation &&
          remote.revision !== row.base.revision))
    )
      throw new Error("Server missing a known revision");

    // Recover a lost acknowledgement even if editing continued after the request.
    if (
      row?.sending &&
      remote?.revision === row.sending.revision &&
      remote.generation === row.sending.generation
    ) {
      await acknowledge(row, remote);
      if (row.revision !== remote.revision) retry = true;
      return;
    }
    if (remote && row?.base?.revision !== remote.revision) {
      const result = await readSyncFile(
        { account: scope, id },
        options(maxTransfer),
      );
      const incoming = await unpack(account, remote, result.data, options);
      let copy: Row | undefined;
      if (row && row.revision !== row.base?.revision) {
        using key = await openFileKey(row.id, account, row.locked);
        const { entry, text } = await contents(key, row);
        if (entry.kind !== "note") throw new Error("Folder conflict");
        if (row.loro && incoming.loro === row.loro) {
          const { mergeSnapshots } = await import("./document");
          const merged = mergeSnapshots(
            key.open(FileRecord.Content, 0, incoming.body),
            key.open(FileRecord.Content, 0, row.body),
          );
          if (merged) {
            incoming.body = key.seal(FileRecord.Content, 0, merged);
            incoming.revision = crypto.randomUUID();
            retry = true;
          }
        } else
          copy = await newRow(
            account,
            { ...entry, name: entry.name + " " + conflict },
            text,
          );
      }
      signal.throwIfAborted();
      if (await installRemote(incoming, row, copy)) changed(id, !!copy);
      else retry = true;
      if (copy) retry = true;
      return;
    }
    if (!row || row.revision === row.base?.revision) return;
    const file = await pack(account, row);
    signal.throwIfAborted();
    if (!(await markSending(row, file.head))) {
      retry = true;
      return;
    }
    if (row.chunks) await uploadParts(account, row, options);
    await writeSyncFile(
      {
        account: scope,
        chunks: row.chunks,
        previous: row.base?.revision,
        file,
      },
      options(file.payload.length),
    );
    await acknowledge(row, file.head);
  }

  for (const id of new Set([...heads.keys(), ...local.keys()])) {
    signal.throwIfAborted();
    try {
      await reconcile(id);
    } catch (error) {
      const status = (error as { status?: number }).status;
      if (
        status === 401 ||
        status === 412 ||
        error instanceof TypeError ||
        signal.aborted
      )
        throw error;
      if (status === 409) retry = true;
      else failure = error;
    }
  }
  if (failure) throw failure;
  return retry;
}
