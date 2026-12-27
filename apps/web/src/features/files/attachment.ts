import { downloadChunk, progressChunk, uploadChunk } from "@agrat/api-client";
import type { OpenAccount } from "@/features/auth/device";
import { FileRecord, openFileKey } from "@/features/keys/file";
import { chunk, edits, getRow, insertRow, newRow, type Row } from "./storage";
import type { NewEntry } from "./useLibrary";
import { base64, bytes } from "./encoding";
import { transferRequest } from "./timeout";

const size = 1024 * 1024;
export const maxSize = 32 * size;
// One encrypted chunk in base64.
const maxChunk = Math.ceil((size + 41) / 3) * 4;
export function count(length: number) {
  if (!Number.isInteger(length) || length < 0 || length > maxSize)
    throw new Error("Invalid file size");
  return Math.max(1, Math.ceil(length / size));
}

export async function attach(
  account: OpenAccount,
  entry: NewEntry,
  file: File,
) {
  const chunks = count(file.size);
  const parts: Uint8Array[] = [];
  const metadata = { ...entry, size: file.size, mime: file.type };
  const row = await newRow(account, metadata);
  using key = await openFileKey(row.id, account, row.locked);
  for (let index = 0; index < chunks; index++) {
    const part = await file
      .slice(index * size, (index + 1) * size)
      .arrayBuffer();
    parts.push(key.seal(FileRecord.Content, index + 2, new Uint8Array(part)));
  }
  await insertRow({ ...row, chunks }, parts);
  edits.dispatchEvent(new Event("saved"));
  return { id: row.id, ...metadata };
}

function reference(account: OpenAccount, id: string) {
  return {
    account: { owner: account.owner, account_key_version: account.version },
    id,
  };
}

/** Returns false if the file was deleted meanwhile. */
export async function uploadParts(
  account: OpenAccount,
  row: Row,
  signal: AbortSignal,
  progress: (percent: number) => void,
) {
  const ref = reference(account, row.id);
  const { data: first } = await transferRequest(signal, progressChunk, ref);
  for (let index = first; index < row.chunks!; index++) {
    progress(Math.floor((index / row.chunks!) * 100));
    const part = await chunk(account.owner, row.id, index);
    if (!part) {
      if ((await getRow(account.owner, row.id))?.deleted) return false;
      throw new Error("Missing local chunk");
    }
    const payload = base64(part);
    await transferRequest(
      signal,
      uploadChunk,
      { ...ref, index, payload },
      payload.length,
    );
  }
  return true;
}

// A snapshot is only installed after every chunk has authenticated. Keep verified
// chunks on interruption so a retry can continue without downloading them again.
export async function downloadParts(
  account: OpenAccount,
  row: Row,
  length: number,
  signal: AbortSignal,
) {
  const ref = reference(account, row.id);
  using key = await openFileKey(row.id, account, row.locked);
  for (let index = 0; index < row.chunks!; index++) {
    const cached = await chunk(account.owner, row.id, index);
    const part =
      cached ??
      bytes(
        (
          await transferRequest(
            signal,
            downloadChunk,
            { ...ref, index },
            maxChunk,
          )
        ).data,
      );
    const plain = key.open(FileRecord.Content, index + 2, part);
    if (plain.length !== Math.min(size, length - index * size))
      throw new Error("Invalid chunk size");
    if (!cached) await chunk(account.owner, row.id, index, part);
  }
}

export async function openAttachment(account: OpenAccount, id: string) {
  const row = await getRow(account.owner, id);
  using key = await openFileKey(id, account, row.locked);
  const metadata = JSON.parse(
    new TextDecoder().decode(key.open(FileRecord.Metadata, 0, row.metadata)),
  );
  if (count(metadata.size) !== row.chunks)
    throw new Error("Invalid attachment");
  const parts: ArrayBuffer[] = [];
  for (let index = 0; index < row.chunks; index++) {
    const sealed = await chunk(account.owner, id, index);
    if (!sealed) throw new Error("Missing chunk");
    parts.push(
      new Uint8Array(key.open(FileRecord.Content, index + 2, sealed)).buffer,
    );
  }
  // Never serve arbitrary active content under the app's origin.
  const type =
    /^(image\/(png|jpeg|webp|gif|avif)|application\/pdf|text\/plain)$/.test(
      metadata.mime,
    )
      ? metadata.mime
      : "application/octet-stream";
  return new Blob(parts, { type });
}
