import { hexToBytes } from "@noble/hashes/utils.js";
import init, {
  FileKey,
  Record as FileRecord,
  wrapping_context,
} from "@/generated/files/agrat_files";
import { unlockWithPassword } from "./account";
import type { LockedAccount } from "./lockedAccount";

export { FileRecord };

export async function unlockFiles(
  username: string,
  wrappingKey: CryptoKey,
  locked: LockedAccount,
): Promise<UnlockedAccount> {
  return {
    key: await unlockWithPassword(
      username,
      wrappingKey,
      locked.locked_account_key,
    ),
    version: locked.account_key_version,
  };
}

// Keep the generation with the key that was unlocked, even after a session refresh.
export type UnlockedAccount = {
  key: CryptoKey;
  version: number;
};

export type LockedFileKey = {
  accountKeyVersion: number;
  bytes: Uint8Array;
};

function context(fileId: string, version: number) {
  if (!Number.isInteger(version) || version < 1 || version > 0x7fffffff)
    throw new Error("Invalid account key version");
  if (!/^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(fileId))
    throw new Error("Invalid file ID");
  const id = hexToBytes(fileId.replaceAll("-", ""));
  return { id, additionalData: new Uint8Array(wrapping_context(id, version)) };
}

// Wasm would silently truncate JS numbers to a 32-bit index.
function position(index: number) {
  if (!Number.isInteger(index) || index < 0 || index > 0xffffffff)
    throw new RangeError("Invalid file record index");
  return index;
}

// Only the file key crosses into Wasm. Discard the temporary JS copy immediately.
async function importFile(id: Uint8Array, key: CryptoKey) {
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", key));
  try {
    const key = FileKey.import(id, raw);
    return {
      seal: (kind: FileRecord, index: number, data: Uint8Array) =>
        key.seal(kind, position(index), data),
      open: (kind: FileRecord, index: number, data: Uint8Array) =>
        key.open(kind, position(index), data),
      [Symbol.dispose]: () => key.free(),
    };
  } finally {
    raw.fill(0);
  }
}

export async function createFileKey(fileId: string, account: UnlockedAccount) {
  await init();
  const { id, additionalData } = context(fileId, account.version);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  // AES-GCM is the Web Crypto container for wrapping 32 random bytes.
  const key = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt"],
  );
  const encrypted = await crypto.subtle.wrapKey("raw", key, account.key, {
    name: "AES-GCM",
    iv,
    additionalData,
  });
  const bytes = new Uint8Array(61);
  bytes[0] = 1;
  bytes.set(iv, 1);
  bytes.set(new Uint8Array(encrypted), 13);
  const locked: LockedFileKey = { accountKeyVersion: account.version, bytes };
  return { file: await importFile(id, key), locked };
}

export async function openFileKey(
  fileId: string,
  account: UnlockedAccount,
  locked: LockedFileKey,
) {
  await init();
  const { id, additionalData } = context(fileId, account.version);
  const { bytes, accountKeyVersion } = locked;
  if (
    accountKeyVersion !== account.version ||
    bytes.length !== 61 ||
    bytes[0] !== 1
  )
    throw new Error("Invalid file key or account key version");
  const key = await crypto.subtle.unwrapKey(
    "raw",
    bytes.slice(13),
    account.key,
    { name: "AES-GCM", iv: bytes.slice(1, 13), additionalData },
    "AES-GCM",
    true,
    ["encrypt"],
  );
  return importFile(id, key);
}
