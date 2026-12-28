import { hkdf } from "@noble/hashes/hkdf.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { Problem } from "@/i18n/problem";
import type { Stretch } from "./argon2.worker";

export const usernamePattern = /^[a-z0-9_]{3,32}$/;

// The same form the server stores. Keys depend on it.
export function canonicalUsername(username: string) {
  const name = username.trim().toLowerCase();
  if (!usernamePattern.test(name)) throw new Problem("keys:username");
  return name;
}

export const deriveKey = (input: Uint8Array, context: string, label: string) =>
  hkdf(sha256, input, utf8ToBytes(context), utf8ToBytes(label), 32);

// In its own thread, because it takes seconds on a phone and over a minute without a JIT.
// Even the async version of the library keeps the page from drawing until it's done.
async function argon2(input: Stretch) {
  const worker = new Worker(new URL("./argon2.worker.ts", import.meta.url), {
    type: "module",
  });
  try {
    return await new Promise<Uint8Array>((resolve, reject) => {
      worker.onmessage = ({ data }) => resolve(data);
      worker.onerror = ({ message }) =>
        reject(new Error(message || "The Argon2 worker didn't start"));
      worker.postMessage(input);
    });
  } finally {
    // Also drops its copy of the secret.
    worker.terminate();
  }
}

// Stretches a secret a person chose, then splits it into a login key for the API
// and a wrapping key that never leaves the device. Neither reveals the other.
// Changing any of this changes everyone's keys, so it needs a new context version.
export async function stretch(
  secret: string,
  salt: Uint8Array,
  context: string,
  loginLabel: string,
) {
  const root = await argon2({
    secret: utf8ToBytes(secret),
    salt,
    options: { m: 65536, t: 3, p: 1, dkLen: 32 },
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
