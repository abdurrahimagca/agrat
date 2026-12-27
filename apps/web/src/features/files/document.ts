import { LoroDoc } from "loro-crdt/base64";

const decode = new TextDecoder("utf-8", { fatal: true });

export function snapshot(doc: LoroDoc) {
  return doc.export({ mode: "snapshot" });
}

export function documentFrom(bytes: Uint8Array, isSnapshot: boolean) {
  const doc = new LoroDoc();
  try {
    if (isSnapshot) doc.import(bytes);
    else if (bytes.length) {
      // Two devices migrating the same legacy revision must agree on the
      // identity of its initial characters, then edit with fresh peer IDs.
      const seed = new LoroDoc();
      try {
        seed.setPeerId(1n);
        seed.getText("body").insert(0, decode.decode(bytes));
        doc.import(snapshot(seed));
      } finally {
        seed.free();
      }
    }
    return doc;
  } catch (error) {
    doc.free();
    throw error;
  }
}

export function mergeSnapshots(server: Uint8Array, local: Uint8Array) {
  const doc = documentFrom(server, true);
  const before = doc.version();
  try {
    doc.import(local);
    const after = doc.version();
    try {
      // Don't publish an identical merge back and forth indefinitely.
      return after.compare(before) === 0 ? undefined : snapshot(doc);
    } finally {
      after.free();
    }
  } finally {
    before.free();
    doc.free();
  }
}

/** Where a caret at `offset` belongs once `from` has been merged into `to`. */
export function moveCaret(from: LoroDoc, to: LoroDoc, offset: number) {
  if (!offset) return 0;
  // Follow the character before the caret, so text added after it stays after it.
  const text = from.getText("body").toString();
  const size = /[\uDC00-\uDFFF]/.test(text[offset - 1] ?? "") ? 2 : 1;
  const cursor = from.getText("body").getCursor(offset - size);
  try {
    const found = cursor && to.getCursorPos(cursor);
    // An update means that the character was deleted.
    if (found) return found.offset + (found.update ? 0 : size);
  } catch {
    // The histories are unrelated.
  }
  return Math.min(offset, to.getText("body").length);
}
