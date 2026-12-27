import { expect, test } from "bun:test";
import { createRecoveryKit, deriveRecovery } from "../recovery";

test("only the kit and correct phrase reproduce both credentials and the wrapping key", async () => {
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
  const params = {
    name: "AES-GCM",
    iv: crypto.getRandomValues(new Uint8Array(12)),
  };
  const data = new Uint8Array([1, 2, 3]);
  const sealed = await crypto.subtle.encrypt(params, first.wrappingKey, data);
  const open = (key: CryptoKey) => crypto.subtle.decrypt(params, key, sealed);
  expect(new Uint8Array(await open(same.wrappingKey))).toEqual(data);
  await expect(open(wrong.wrappingKey)).rejects.toThrow();
  await expect(open(rotated.wrappingKey)).rejects.toThrow();
}, 30000);
