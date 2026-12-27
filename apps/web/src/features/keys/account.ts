import type { LockedKeys, RecoveryKeys } from "@agrat/api-client";
import { bytesToHex, hexToBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import { checkNewPassword, derivePassword } from "./password";
import { deriveRecovery, type RecoveryKit } from "./recovery";
import { canonicalUsername } from "./stretch";
import { Problem } from "@/i18n/problem";

// The account key will lock the keys of files. It's random and never changes, so a
// new password or kit only has to lock it again, not every file. The server stores
// it only in locked form.
type LockedWith = "password" | "recovery";

const params = (
  iv: Uint8Array<ArrayBuffer>,
  username: string,
  by: LockedWith,
) => ({
  name: "AES-GCM",
  iv,
  // A copy opens only for its own account and purpose.
  additionalData: new Uint8Array(
    utf8ToBytes(`agrat account key v1/${by}/${username}`),
  ),
});

export const createAccountKey = (): Promise<CryptoKey> =>
  crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, [
    "wrapKey",
    "unwrapKey",
  ]);

async function lock(
  accountKey: CryptoKey,
  wrappingKey: CryptoKey,
  username: string,
  by: LockedWith,
) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const locked = await crypto.subtle.wrapKey(
    "raw",
    accountKey,
    wrappingKey,
    params(iv, username, by),
  );
  return bytesToHex(iv) + bytesToHex(new Uint8Array(locked));
}

async function unlock(
  locked: string,
  wrappingKey: CryptoKey,
  username: string,
  by: LockedWith,
  extractable: boolean,
) {
  const bytes = new Uint8Array(hexToBytes(locked));
  return crypto.subtle.unwrapKey(
    "raw",
    bytes.subarray(12),
    wrappingKey,
    params(bytes.slice(0, 12), username, by),
    "AES-GCM",
    extractable,
    ["wrapKey", "unwrapKey"],
  );
}

// Signing in. Scripts can use the returned key but not read it. That only holds if the
// wrapping key is dropped afterwards, because it can open the locked copy again.
export async function unlockWithPassword(
  username: string,
  wrappingKey: CryptoKey,
  locked: string,
) {
  return unlock(
    locked,
    wrappingKey,
    canonicalUsername(username),
    "password",
    false,
  );
}

// What signup and recovery send to finish. Make a new account key for a signup. For
// a recovery, pass the one from `unlockWithKit`, or the files are lost.
export async function newCredentials(
  password: string,
  kit: RecoveryKit,
  answer: string,
  accountKey: CryptoKey,
): Promise<{
  password_key: string;
  recovery: RecoveryKeys;
  locked_keys: LockedKeys;
}> {
  checkNewPassword(password);
  const name = kit.username;
  const [byPassword, byKit] = await Promise.all([
    derivePassword(name, password),
    deriveRecovery(kit, answer),
  ]);
  const [passwordCopy, recoveryCopy] = await Promise.all([
    lock(accountKey, byPassword.wrappingKey, name, "password"),
    lock(accountKey, byKit.wrappingKey, name, "recovery"),
  ]);
  return {
    password_key: byPassword.passwordKey,
    recovery: byKit.recovery,
    locked_keys: { password: passwordCopy, recovery: recoveryCopy },
  };
}

// Recovering. The key can be read so that it can be locked again. Drop it after that.
export async function unlockWithKit(
  kit: RecoveryKit,
  wrappingKey: CryptoKey,
  locked: string,
) {
  return unlock(locked, wrappingKey, kit.username, "recovery", true);
}

// The settings ask for the password again. If it's wrong, the copy doesn't open.
async function unlockAgain(
  username: string,
  wrappingKey: CryptoKey,
  locked: string,
) {
  try {
    return await unlock(locked, wrappingKey, username, "password", true);
  } catch {
    throw new Problem("keys:wrongPassword");
  }
}

// Changing the password while signed in. The kit's copy stays as it is.
export async function lockWithNewPassword(
  username: string,
  password: string,
  newPassword: string,
  locked: string,
) {
  checkNewPassword(newPassword);
  const [before, after] = await Promise.all([
    derivePassword(username, password),
    derivePassword(username, newPassword),
  ]);
  const accountKey = await unlockAgain(username, before.wrappingKey, locked);
  return {
    password_key: before.passwordKey,
    new_password_key: after.passwordKey,
    locked_account_key: await lock(
      accountKey,
      after.wrappingKey,
      username,
      "password",
    ),
  };
}

// Replacing the kit while signed in. Asks for the password again, and opens the copy
// kept from signing in.
export async function replaceKit(
  password: string,
  locked: string,
  kit: RecoveryKit,
  answer: string,
) {
  const name = kit.username;
  const [byPassword, byKit] = await Promise.all([
    derivePassword(name, password),
    deriveRecovery(kit, answer),
  ]);
  const accountKey = await unlockAgain(name, byPassword.wrappingKey, locked);
  return {
    password_key: byPassword.passwordKey,
    recovery: byKit.recovery,
    locked_account_key: await lock(
      accountKey,
      byKit.wrappingKey,
      name,
      "recovery",
    ),
  };
}
