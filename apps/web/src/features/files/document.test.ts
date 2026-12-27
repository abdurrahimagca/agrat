import { expect, test } from "bun:test";
import { documentFrom, mergeSnapshots, snapshot } from "./document";

test("offline edits converge without duplicating migrated text or retrying an identical merge", () => {
  const old = new TextEncoder().encode("hello 🌊");
  const a = documentFrom(old, false);
  const b = documentFrom(old, false);
  a.getText("body").insert(0, "A ");
  b.getText("body").insert("hello 🌊".length, " B");
  const left = snapshot(a),
    right = snapshot(b);
  a.free();
  b.free();
  const first = mergeSnapshots(left, right)!;
  const second = mergeSnapshots(right, left)!;
  for (const data of [first, second]) {
    const doc = documentFrom(data, true);
    expect(doc.getText("body").toString()).toBe("A hello 🌊 B\n");
    doc.free();
  }
  expect(mergeSnapshots(first, second)).toBeUndefined();
});
