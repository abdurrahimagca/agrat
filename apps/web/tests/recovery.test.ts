import { expect, test } from "bun:test";
import { createRecoveryKit, deriveRecovery } from "../recovery";

test("only the kit and correct phrase reproduce both credentials", async () => {
  const kit = createRecoveryKit("Night_Owl", "Which words?");
  const phrase = "lilac telescope river velvet";
  expect(kit.username).toBe("night_owl");
  expect(JSON.stringify(kit)).not.toContain(phrase);
  const first = await deriveRecovery(kit, phrase);
  const same = await deriveRecovery(kit, phrase);
  const wrong = await deriveRecovery(kit, phrase + "x");
  const rotated = await deriveRecovery(
    createRecoveryKit(kit.username, kit.question),
    phrase,
  );
  expect(same.recovery).toEqual(first.recovery);
  expect(wrong.recovery.kit_key).toBe(first.recovery.kit_key);
  expect(wrong.recovery.answer_key).not.toBe(first.recovery.answer_key);
  expect(rotated.recovery.kit_key).not.toBe(first.recovery.kit_key);
  expect(rotated.recovery.answer_key).not.toBe(first.recovery.answer_key);
  expect(first.wrappingKey.extractable).toBe(false);
}, 30000);
