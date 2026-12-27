import { expect, test } from "bun:test";
import { checkNewPassword, derivePassword } from "../password";

// If this fails, existing accounts can no longer sign in.
test("the login key never changes for a username and password", async () => {
  const { passwordKey, wrappingKey } = await derivePassword(
    " Owl ",
    "correct horse battery",
  );
  expect(passwordKey).toBe(
    "1ec0b426c2db8a60110cc13ba3dd6203ad815e2c4398af263e0c54f44d98ee9e",
  );
  expect(wrappingKey.extractable).toBe(false);
}, 30000);

test("another username or password gives other keys", async () => {
  const [first, name, password] = await Promise.all([
    derivePassword("owl", "correct horse battery"),
    derivePassword("owl2", "correct horse battery"),
    derivePassword("owl", "correct horse batterz"),
  ]);
  const keys = [first, name, password].map((keys) => keys.passwordKey);
  expect(new Set(keys).size).toBe(3);

  const params = { name: "AES-GCM", iv: new Uint8Array(12) };
  const data = new Uint8Array([1, 2, 3]);
  const sealed = await crypto.subtle.encrypt(params, first.wrappingKey, data);
  await expect(
    crypto.subtle.decrypt(params, password.wrappingKey, sealed),
  ).rejects.toThrow();
}, 30000);

test("composed and decomposed accents are the same password", async () => {
  const [composed, decomposed] = await Promise.all([
    derivePassword("owl", "caf\u00e9 au lait 42"),
    derivePassword("owl", "cafe\u0301 au lait 42"),
  ]);
  expect(composed.passwordKey).toBe(decomposed.passwordKey);
}, 30000);

test("new passwords need 12 characters", () => {
  expect(() => checkNewPassword("a".repeat(11))).toThrow();
  expect(() => checkNewPassword("🦉".repeat(11))).toThrow();
  checkNewPassword("a".repeat(12));
});
