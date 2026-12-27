import type { RecoveryKeys } from "@agrat/api-client";
import { argon2idAsync } from "@noble/hashes/argon2.js";
import { hkdf } from "@noble/hashes/hkdf.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, hexToBytes, utf8ToBytes } from "@noble/hashes/utils.js";

// Print or save this locally. The prompt is a reminder, never a secret.
export interface RecoveryKit {
  version: 1;
  username: string;
  question: string;
  key: string;
}

export function createRecoveryKit(
  username: string,
  question: string,
): RecoveryKit {
  const name = username.trim().toLowerCase();
  if (!/^[a-z0-9_]{3,32}$/.test(name)) throw new Error("Invalid username");
  const prompt = question.trim();
  if (!prompt || prompt.length > 256)
    throw new Error("Invalid recovery question");
  return {
    version: 1,
    username: name,
    question: prompt,
    key: bytesToHex(crypto.getRandomValues(new Uint8Array(32))),
  };
}

// Only send 'recovery' to the API. Keep the key for wrapping the account key
// out of JSON and prevent export of the key material through Web Crypto.
export async function deriveRecovery(kit: RecoveryKit, answer: string) {
  if (
    kit.version !== 1 ||
    !/^[a-z0-9_]{3,32}$/.test(kit.username) ||
    !/^[0-9a-f]{64}$/.test(kit.key)
  )
    throw new Error("Invalid recovery kit");
  const phrase = answer.normalize("NFC").trim();
  if (Array.from(phrase).length < 20)
    throw new Error(
      "Use several unrelated words totaling at least 20 characters",
    );

  const key = hexToBytes(kit.key);
  const context = utf8ToBytes("agrat recovery v1/" + kit.username);
  const derive = (input: Uint8Array, label: string) =>
    hkdf(sha256, input, context, utf8ToBytes(label), 32);
  const root = await argon2idAsync(utf8ToBytes(phrase), key, {
    m: 65536,
    t: 3,
    p: 1,
    dkLen: 32,
  });
  try {
    const recovery: RecoveryKeys = {
      kit_key: bytesToHex(derive(key, "kit")),
      answer_key: bytesToHex(derive(root, "answer")),
    };
    const wrappingKey = await crypto.subtle.importKey(
      "raw",
      derive(root, "wrap"),
      "AES-GCM",
      false,
      ["encrypt", "decrypt"],
    );
    return { recovery, wrappingKey };
  } finally {
    key.fill(0);
    root.fill(0);
  }
}
