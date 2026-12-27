import { expect, test } from "bun:test";
import {
  createAccountKey,
  lockWithNewPassword,
  newCredentials,
  replaceKit,
  unlockWithKit,
  unlockWithPassword,
} from "./account";
import { derivePassword } from "./password";
import { createRecoveryKit, deriveRecovery } from "./recovery";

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

// If this fails, existing account keys can no longer be opened.
test("copies locked earlier still open", async () => {
  const oldKit = {
    version: 1 as const,
    username: "owl",
    question: "Which words?",
    key: "ab".repeat(32),
  };
  const [byPassword, byKit] = await Promise.all([
    derivePassword("owl", password),
    deriveRecovery(oldKit, answer),
  ]);
  expect(byKit.recovery).toEqual({
    kit_key: "e9ee18efd70a6a66e2460fa108dc3dfc53d1ac975072109f1e90a73f195ed0a6",
    answer_key:
      "094c60366b7e60e65cb076d8c4c4ac0483d8374e886ceeccd3a8ed96ebd996fd",
  });
  const fromKit = await unlockWithKit(
    oldKit,
    byKit.wrappingKey,
    "da5789b072ff62a9ba1ec74ebb957f6b16703aa9a7f6a1aa44a8b63683564f2feed2d290166031db0a81a9421349471b063f7fdd5c7971de6c377bfa",
  );
  expect(await raw(fromKit)).toEqual(new Uint8Array(32).fill(7));
  // Also with the name as someone might type it.
  const locked =
    "dcea27d63bda63771975da05663fa401a650f62e2dc193415de39fcb6173d64f8e8f19795fa59621b4448aec7f749e290de3af63f676dc615bcc4d91";
  for (const name of ["owl", " Owl "])
    await unlockWithPassword(name, byPassword.wrappingKey, locked);
}, 30000);

test("weak passwords and wrong answers are refused", async () => {
  const accountKey = await createAccountKey();
  await expect(
    newCredentials("short", kit, answer, accountKey),
  ).rejects.toThrow("keys:passwordTooShort");
  const sent = await newCredentials(password, kit, answer, accountKey);
  const wrong = await deriveRecovery(kit, answer + "x");
  await expect(
    unlockWithKit(kit, wrong.wrappingKey, sent.locked_keys.recovery),
  ).rejects.toThrow();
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

test("changing the password locks the same key again", async () => {
  const accountKey = await createAccountKey();
  const { locked_keys } = await newCredentials(
    password,
    kit,
    answer,
    accountKey,
  );
  const next = "a much newer password";
  const change = (current: string, to = next) =>
    lockWithNewPassword("owl", current, to, locked_keys.password);
  await expect(change("not the password")).rejects.toThrow("keys:wrongPassword");
  await expect(change(password, "short")).rejects.toThrow("keys:passwordTooShort");

  const sent = await change(password);
  const [before, after] = await Promise.all([
    derivePassword("owl", password),
    derivePassword("owl", next),
  ]);
  expect(sent.password_key).toBe(before.passwordKey);
  expect(sent.new_password_key).toBe(after.passwordKey);
  // Replacing the kit gives a readable copy of the key behind the new password.
  const newKit = createRecoveryKit("owl", "Which words?");
  const { locked_account_key } = await replaceKit(
    next,
    sent.locked_account_key,
    newKit,
    answer,
  );
  const { wrappingKey } = await deriveRecovery(newKit, answer);
  const opened = await unlockWithKit(newKit, wrappingKey, locked_account_key);
  expect(await raw(opened)).toEqual(await raw(accountKey));
}, 30000);
