import { expect, test } from "bun:test";
import {
  createRecoveryKit,
  groupKey,
  readKitFile,
  typedKit,
} from "../recovery";

const kit = createRecoveryKit("owl", "Which words?");

test("a kit can be read back from its file and from paper", () => {
  expect(readKitFile(JSON.stringify(kit))).toEqual(kit);
  const typed = typedKit(" Owl ", groupKey(kit.key).toUpperCase() + "\n");
  expect(typed).toEqual({ ...kit, question: "" });
});

test("other files and incomplete keys are refused", () => {
  for (const file of [
    "",
    "null",
    "{}",
    JSON.stringify({ ...kit, version: 2 }),
    JSON.stringify({ ...kit, key: kit.key.slice(1) }),
  ])
    expect(() => readKitFile(file)).toThrow("Not a recovery kit");
  expect(() => typedKit("owl", kit.key + "0")).toThrow(
    "Check the recovery key",
  );
});
