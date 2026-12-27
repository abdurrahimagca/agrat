import { base64, bytes } from "./encoding";
import { count, downloadParts, uploadParts } from "./attachment";
import { maxTransfer, transferRequest } from "./timeout";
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
  type Copy,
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
  // Encrypted like any other, so the server can't delete files by itself.
  const data = row.deleted ? { deleted: true } : await contents(key, row);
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
  signal: AbortSignal,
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
  if (
    data.id !== head.id ||
    data.revision !== head.revision ||
    data.generation !== head.generation
  )
    throw new Error("Invalid snapshot");
  const known = {
    id: head.id,
    owner: account.owner,
    revision: head.revision,
    base: head,
    locked,
  };
  if (data.deleted === true) {
    const nothing = new Uint8Array();
    return { ...known, deleted: true, metadata: nothing, body: nothing };
  }
  const { entry, text } = data;
  if (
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
  const metadata = key.seal(
    FileRecord.Metadata,
    0,
    encoder.encode(JSON.stringify(entry)),
  );
  const row: Row = {
    ...known,
    loro: data.snapshot ? data.origin : undefined,
    metadata,
    synced: metadata,
    body: key.seal(FileRecord.Content, 0, body),
  };
  if (entry.kind === "attachment") {
    row.chunks = count(entry.size);
    await downloadParts(account, row, entry.size, signal);
  }
  return row;
}

/**
 * Combines what changed here since the last sync with a newer version from the server.
 * Names and folders keep the side that changed them. Texts merge, or become two notes.
 * A delete never takes text with it that the other side hadn't seen.
 */
async function combine(
  account: OpenAccount,
  row: Row,
  incoming: Row,
  suffix: string,
): Promise<{ next: Row; copy?: Row; reason?: Copy }> {
  // Deleted here, but changed elsewhere first.
  if (row.deleted) return { next: incoming };
  using key = await openFileKey(row.id, account, row.locked);
  const read = (metadata: Uint8Array): NewEntry =>
    JSON.parse(decoder.decode(key.open(FileRecord.Metadata, 0, metadata)));
  const mine = read(row.metadata);
  // Only notes are edited, and the first edit gives them a history.
  const copyOf = (name: string) =>
    newRow(
      account,
      { ...mine, name },
      row.loro ? key.open(FileRecord.Content, 0, row.body) : undefined,
    );
  if (incoming.deleted)
    return row.edited
      ? { next: incoming, copy: await copyOf(mine.name), reason: "kept" }
      : { next: incoming };

  const next = { ...incoming };
  const base = row.synced && read(row.synced);
  const theirs = read(incoming.metadata);
  const merged = {
    ...theirs,
    name: mine.name === base?.name ? theirs.name : mine.name,
    parent: mine.parent === base?.parent ? theirs.parent : mine.parent,
  };
  if (merged.name !== theirs.name || merged.parent !== theirs.parent) {
    const metadata = encoder.encode(JSON.stringify(merged));
    next.metadata = key.seal(FileRecord.Metadata, 0, metadata);
    next.revision = crypto.randomUUID();
  }
  if (!row.edited) return { next };
  if (!row.loro || incoming.loro !== row.loro)
    return {
      next,
      copy: await copyOf(mine.name + " " + suffix),
      reason: "conflict",
    };
  const { mergeSnapshots } = await import("./document");
  const body = mergeSnapshots(
    key.open(FileRecord.Content, 0, incoming.body),
    key.open(FileRecord.Content, 0, row.body),
  );
  if (body) {
    next.body = key.seal(FileRecord.Content, 0, body);
    next.revision = crypto.randomUUID();
    next.edited = true;
  }
  return { next };
}

type Events = {
  /** Another version of a file is on this device now. */
  changed: (id: string, copy?: Copy) => void;
  progress: (id: string, percent: number) => void;
};

export async function syncFiles(
  account: OpenAccount,
  signal: AbortSignal,
  conflict: string,
  { changed, progress }: Events,
) {
  const scope = { owner: account.owner, account_key_version: account.version };
  const local = new Map(
    (await records(account.owner)).map((row) => [row.id, row]),
  );
  const { data } = await transferRequest(signal, listSyncFiles, scope);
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
      if (row.chunks && !row.base) changed(id);
      if (row.revision !== remote.revision) retry = true;
      return;
    }
    if (remote && row?.base?.revision !== remote.revision) {
      const result = await transferRequest(
        signal,
        readSyncFile,
        { account: scope, id },
        maxTransfer,
      );
      const incoming = await unpack(account, remote, result.data, signal);
      const { next, copy, reason } =
        row && row.revision !== row.base?.revision
          ? await combine(account, row, incoming, conflict)
          : { next: incoming };
      signal.throwIfAborted();
      if (await installRemote(next, row, copy)) changed(id, reason);
      else retry = true;
      if (copy || next.revision !== remote.revision) retry = true;
      return;
    }
    if (!row || row.revision === row.base?.revision) return;
    const file = await pack(account, row);
    signal.throwIfAborted();
    if (!(await markSending(row, file.head))) {
      retry = true;
      return;
    }
    // Afterwards only the name and folder of an uploaded file can change.
    const upload = row.chunks && !row.base;
    if (
      upload &&
      !(await uploadParts(account, row, signal, (percent) =>
        progress(id, percent),
      ))
    ) {
      retry = true;
      return;
    }
    await transferRequest(
      signal,
      writeSyncFile,
      {
        account: scope,
        chunks: row.chunks,
        deleted: row.deleted,
        previous: row.base?.revision,
        file,
      },
      file.payload.length,
    );
    await acknowledge(row, file.head);
    if (upload) changed(id);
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
