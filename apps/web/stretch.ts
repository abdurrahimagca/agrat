import { argon2idAsync } from "@noble/hashes/argon2.js";
import { hkdf } from "@noble/hashes/hkdf.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { strings } from "./strings";

export const usernamePattern = /^[a-z0-9_]{3,32}$/;

// The same form the server stores. Keys depend on it.
export function canonicalUsername(username: string) {
  const name = username.trim().toLowerCase();
  if (!usernamePattern.test(name)) throw new Error(strings.errors.username);
  return name;
}

export const deriveKey = (input: Uint8Array, context: string, label: string) =>
  hkdf(sha256, input, utf8ToBytes(context), utf8ToBytes(label), 32);

// Stretches a secret a person chose, then splits it into a login key for the API
// and a wrapping key that never leaves the device. Neither reveals the other.
// Changing any of this changes everyone's keys, so it needs a new context version.
export async function stretch(
  secret: string,
  salt: Uint8Array,
  context: string,
  loginLabel: string,
) {
  const root = await argon2idAsync(utf8ToBytes(secret), salt, {
    m: 65536,
    t: 3,
    p: 1,
    dkLen: 32,
  });
  try {
    const wrappingKey = await crypto.subtle.importKey(
      "raw",
      deriveKey(root, context, "wrap"),
      "AES-GCM",
      false,
      ["wrapKey", "unwrapKey"],
    );
    return {
      loginKey: bytesToHex(deriveKey(root, context, loginLabel)),
      wrappingKey,
    };
  } finally {
    root.fill(0);
  }
}
