import { expect, test } from "bun:test";
import { resources } from "./resources";

const placeholders = (text: string) =>
  [...text.matchAll(/{{\s*(\w+)/g)].map(([, name]) => name).sort();

// Missing texts already fail the type check.
test("Turkish texts have the same placeholders as the English ones", () => {
  for (const [feature, texts] of Object.entries(resources.en))
    for (const [key, text] of Object.entries(texts)) {
      const turkish = resources.tr[feature as keyof typeof resources.tr][key];
      expect([key, placeholders(turkish)]).toEqual([key, placeholders(text)]);
    }
});
