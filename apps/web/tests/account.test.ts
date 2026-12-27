import { expect, test } from "bun:test";
import {
  createAccountKey,
  newCredentials,
  replaceKit,
  unlockWithKit,
  unlockWithPassword,
} from "../account";
import { derivePassword } from "../password";
import { createRecoveryKit, deriveRecovery } from "../recovery";

const password = "correct horse battery";
const answer = "lilac telescope river velvet";
const kit = createRecoveryKit("owl", "Which words?");

const raw = async (key: CryptoKey) =>
  new Uint8Array(await crypto.subtle.exportKey("raw", key));

test("the password and the kit both open the same account key", async () => {
  const accountKey = await createAccountKey();
  const sent = await newCredentials(password, kit, answer, accountKey);
  const { passwordKey, wrappingKey } = await derivePassword("owl", password);
  const byKit = await deriveRecovery(kit, answer);
  expect(sent.password_key).toBe(passwordKey);
  expect(sent.recovery).toEqual(byKit.recovery);
  for (const locked of Object.values(sent.locked_keys))
    expect(locked).toMatch(/^[0-9a-f]{120}$/);

  const recovered = await unlockWithKit(
    kit,
    byKit.wrappingKey,
    sent.locked_keys.recovery,
  );
  expect(await raw(recovered)).toEqual(await raw(accountKey));

  // The signed-in key can't be read, so compare what it can open.
  const opened = await unlockWithPassword(
    "owl",
    wrappingKey,
    sent.locked_keys.password,
  );
  expect(opened.extractable).toBe(false);
  const fileKey = await createAccountKey();
  const box = { name: "AES-GCM", iv: new Uint8Array(12) };
  const lockedFile = await crypto.subtle.wrapKey("raw", fileKey, opened, box);
  const file = await crypto.subtle.unwrapKey(
    "raw",
    lockedFile,
    accountKey,
    box,
    "AES-GCM",
    true,
    ["wrapKey"],
  );
  expect(await raw(file)).toEqual(await raw(fileKey));

  // Wrong password, another account, swapped copies and changed bytes all fail.
  const wrong = await derivePassword("owl", password + "x");
  const { password: byPassword, recovery } = sent.locked_keys;
  const last = byPassword.endsWith("0") ? "1" : "0";
  for (const attempt of [
    () => unlockWithPassword("owl", wrong.wrappingKey, byPassword),
    () => unlockWithPassword("owl2", wrappingKey, byPassword),
    () => unlockWithPassword("owl", wrappingKey, recovery),
    () =>
      unlockWithPassword("owl", wrappingKey, byPassword.slice(0, -1) + last),
  ])
    await expect(attempt()).rejects.toThrow();
}, 30000);

test("replacing the kit keeps the account key", async () => {
  const accountKey = await createAccountKey();
  const first = await newCredentials(password, kit, answer, accountKey);
  const nextKit = createRecoveryKit("owl", "Other words?");
  const sent = await replaceKit(
    password,
    first.locked_keys.password,
    nextKit,
    answer,
  );
  expect(sent.password_key).toBe(first.password_key);
  const { recovery, wrappingKey } = await deriveRecovery(nextKit, answer);
  expect(sent.recovery).toEqual(recovery);
  const opened = await unlockWithKit(
    nextKit,
    wrappingKey,
    sent.locked_account_key,
  );
  expect(await raw(opened)).toEqual(await raw(accountKey));
  const old = await deriveRecovery(kit, answer);
  await expect(
    unlockWithKit(kit, old.wrappingKey, sent.locked_account_key),
  ).rejects.toThrow();
}, 30000);
