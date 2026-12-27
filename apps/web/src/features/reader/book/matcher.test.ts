import { expect, test } from "bun:test";
import { matchesIn } from "./matcher";

const places = (texts: string[], query: string) =>
  [...matchesIn(texts, query)].map(({ at }) => at);

test("finds matches inside and across pieces of text", () => {
  const texts = ["Bir ", "ış", "", "ık", " ve ışık"];
  expect(places(texts, "isik")).toEqual([
    [1, 0, 3, 2],
    [4, 4, 4, 8],
  ]);
  expect(places(["ışık", "ışık"], "ışık")).toEqual([
    [0, 0, 0, 4],
    [1, 0, 1, 4],
  ]);
  expect(places([], "a")).toEqual([]);
});
