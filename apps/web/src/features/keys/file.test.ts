import { expect, test } from "bun:test";
import { hexToBytes } from "@noble/hashes/utils.js";
import { initSync } from "@/generated/files/agrat_files";
import { createFileKey, FileRecord, openFileKey, unlockFiles } from "./file";
import { createAccountKey, newCredentials, unlockWithKit } from "./account";
import { readLockedAccount } from "./lockedAccount";
import { derivePassword } from "./password";
import { createRecoveryKit, deriveRecovery } from "./recovery";

initSync({
  module: await Bun.file(
    new URL("../../generated/files/agrat_files_bg.wasm", import.meta.url),
  ).bytes(),
});

const id = "11111111-1111-4111-8111-111111111111";
const text = new TextEncoder();

test("opens a native file and rejects mismatched keys and versions", async () => {
  const vector = await Bun.file(
    new URL("../../../../../crates/files/tests/native-v1.txt", import.meta.url),
  ).text();
  const [bytes, data] = vector
    .trim()
    .split("\n")
    .map((line) => hexToBytes(line));
  const key = await crypto.subtle.importKey(
    "raw",
    new Uint8Array(32).fill(42),
    "AES-GCM",
    false,
    ["unwrapKey"],
  );
  const account = { key, version: 7 };
  const locked = { bytes, accountKeyVersion: 7 };
  using file = await openFileKey(id, account, locked);
  expect(file.open(FileRecord.Content, 3, data)).toEqual(
    text.encode("merhaba"),
  );
  expect(() => file.open(FileRecord.Metadata, 3, data)).toThrow();
  expect(() => file.open(FileRecord.Content, 2 ** 32 + 3, data)).toThrow();
  expect(() => file.seal(FileRecord.Content, -1, data)).toThrow();
  await expect(
    openFileKey(crypto.randomUUID(), account, locked),
  ).rejects.toThrow();
  await expect(openFileKey(id, { key, version: 8 }, locked)).rejects.toThrow();
  await expect(
    openFileKey(
      id,
      { key, version: 8 },
      {
        ...locked,
        accountKeyVersion: 8,
      },
    ),
  ).rejects.toThrow();
  await expect(
    openFileKey(
      id,
      {
        key: await createAccountKey(),
        version: 7,
      },
      locked,
    ),
  ).rejects.toThrow();
});

test("a second device and kit recovery can read the same file", async () => {
  const kit = createRecoveryKit("owl", "Which words?");
  const answer = "lilac telescope river velvet";
  const password = "correct horse battery";
  const original = await createAccountKey();
  const { locked_keys } = await newCredentials(password, kit, answer, original);
  const created = await createFileKey(id, { key: original, version: 1 });
  using first = created.file;
  const title = first.seal(FileRecord.Metadata, 0, text.encode("Çizim"));
  const data = first.seal(FileRecord.Content, 0, new Uint8Array([0, 255]));
  const login = await derivePassword(kit.username, password);
  const recovery = await deriveRecovery(kit, answer);
  const saved = readLockedAccount(locked_keys.password);
  expect(saved.account_key_version).toBe(1);
  expect(
    readLockedAccount(`7:${locked_keys.password}`).account_key_version,
  ).toBe(7);
  expect(() => readLockedAccount(`0:${locked_keys.password}`)).toThrow();
  for (const account of [
    await unlockFiles(kit.username, login.wrappingKey, saved),
    {
      key: await unlockWithKit(kit, recovery.wrappingKey, locked_keys.recovery),
      version: 1,
    },
  ]) {
    using file = await openFileKey(id, account, created.locked);
    expect(file.open(FileRecord.Metadata, 0, title)).toEqual(
      text.encode("Çizim"),
    );
    expect(file.open(FileRecord.Content, 0, data)).toEqual(
      new Uint8Array([0, 255]),
    );
  }
}, 30000);
