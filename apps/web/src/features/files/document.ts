import { LoroDoc } from "loro-crdt/base64";

const decode = new TextDecoder("utf-8", { fatal: true });

export function snapshot(doc: LoroDoc) {
  return doc.export({ mode: "snapshot" });
}

/** Formatting of characters. */
export const marks = ["bold", "italic", "code", "highlight"] as const;
/** What a line is. The line break at its end carries it. */
export const lineLabels = ["kind", "indent", "checked"] as const;

export function documentFrom(bytes: Uint8Array, isSnapshot: boolean) {
  const doc = new LoroDoc();
  doc.configTextStyle({
    ...Object.fromEntries(marks.map((name) => [name, { expand: "after" }])),
    ...Object.fromEntries(lineLabels.map((name) => [name, { expand: "none" }])),
  });
  try {
    if (isSnapshot) doc.import(bytes);
    else if (bytes.length) {
      // Two devices migrating the same legacy revision must agree on the
      // identity of its initial characters, then edit with fresh peer IDs.
      const seed = new LoroDoc();
      try {
        seed.setPeerId(1n);
        const body = seed.getText("body");
        const text = decode.decode(bytes);
        body.insert(0, text);
        // Every line of a note ends in a line break. If each device added its own with the
        // first edit, merging them would leave another line.
        if (!text.endsWith("\n")) body.insert(text.length, "\n");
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
