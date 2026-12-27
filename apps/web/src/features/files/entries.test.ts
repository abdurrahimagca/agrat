import { expect, test } from "bun:test";
import { type Entry, reachable, sorted, withContents } from "./entries";

const folder = (id: string, parent: string, name = id): Entry => ({
  id,
  parent,
  name,
  kind: "folder",
});
const parents = (entries: Entry[]) =>
  Object.fromEntries(reachable(entries).map(({ id, parent }) => [id, parent]));

test("files without a way to a root go to the Inbox", () => {
  expect(
    parents([
      folder("a", "library"),
      folder("b", "a"),
      folder("lost", "gone"),
      folder("inside", "lost"),
    ]),
  ).toEqual({ a: "library", b: "a", lost: "inbox", inside: "lost" });
});

test("folders moved into each other are found again on every device", () => {
  const loop = [folder("b", "c"), folder("c", "a"), folder("a", "b"), folder("d", "c")];
  const expected = { a: "inbox", b: "c", c: "a", d: "c" };
  expect(parents(loop)).toEqual(expected);
  expect(parents(loop.toReversed())).toEqual(expected);
  expect(parents([folder("self", "self")])).toEqual({ self: "inbox" });
});

test("a folder comes with everything in it", () => {
  const entries = [folder("a", "inbox"), folder("b", "a"), folder("c", "b"), folder("d", "inbox")];
  expect(withContents("a", entries)).toEqual(["a", "b", "c"]);
});

test("folders come first, then names in the reader's language", () => {
  const names = (language: string) =>
    sorted(
      [
        { ...folder("1", "inbox", "Zar 10"), kind: "note" },
        { ...folder("2", "inbox", "Çay"), kind: "note" },
        { ...folder("3", "inbox", "Zar 9"), kind: "note" },
        { ...folder("4", "inbox", "Cz"), kind: "note" },
        folder("5", "inbox", "Şiir"),
      ],
      language,
    ).map(({ name }) => name);
  expect(names("tr")).toEqual(["Şiir", "Cz", "Çay", "Zar 9", "Zar 10"]);
  expect(names("en")).toEqual(["Şiir", "Çay", "Cz", "Zar 9", "Zar 10"]);
});
