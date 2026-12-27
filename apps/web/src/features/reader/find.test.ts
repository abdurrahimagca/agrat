import { expect, test } from "bun:test";
import { excerpt, findIn } from "./find";

const found = (text: string, query: string) =>
  findIn(text, query).map(([start, end]) => text.slice(start, end));

test("finds Turkish words however they're typed", () => {
  expect(found("IŞIK, ışık, Işık ve isik", "ışık")).toEqual(["IŞIK", "ışık", "Işık", "isik"]);
  expect(found("İSTANBUL istanbul", "Istanbul")).toEqual(["İSTANBUL", "istanbul"]);
});

test("finds text that runs over lines and pages of odd spaces", () => {
  expect(found("Bana  seni\ngerek", "seni gerek")).toEqual(["seni\ngerek"]);
  // Decomposed letters, as some PDFs store them.
  expect(found("s\u0327iir ve şiir", "şiir")).toEqual(["s\u0327iir", "şiir"]);
});

test("places stay right after characters that fold into more or fewer", () => {
  expect(found("ﬁlm 😀 é son", "son")).toEqual(["son"]);
  expect(found("ﬁlm", "film")).toEqual(["ﬁlm"]);
  expect(found("ﬁlm", "f")).toEqual(["ﬁ"]);
});

test("nothing is found for an empty query", () => {
  expect(findIn("text", "  ")).toEqual([]);
});

test("an excerpt has the words around it", () => {
  const text = "a".repeat(60) + " here " + "b".repeat(60);
  const [at] = findIn(text, "here");
  const { before, match, after } = excerpt(text, at);
  expect(match).toBe("here");
  expect(before).toStartWith("…");
  expect(before.length).toBe(41);
  expect(after.length).toBe(40);
});
