import type { RecoveryKeys } from "@agrat/api-client";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import { deriveKey, stretch, usernamePattern } from "./stretch";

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
  if (!usernamePattern.test(name)) throw new Error("Invalid username");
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
    !usernamePattern.test(kit.username) ||
    !/^[0-9a-f]{64}$/.test(kit.key)
  )
    throw new Error("Invalid recovery kit");
  const phrase = answer.normalize("NFC").trim();
  if (Array.from(phrase).length < 20)
    throw new Error(
      "Use several unrelated words totaling at least 20 characters",
    );

  const key = hexToBytes(kit.key);
  const context = "agrat recovery v1/" + kit.username;
  try {
    const { loginKey, wrappingKey } = await stretch(
      phrase,
      key,
      context,
      "answer",
    );
    const recovery: RecoveryKeys = {
      kit_key: bytesToHex(deriveKey(key, context, "kit")),
      answer_key: loginKey,
    };
    return { recovery, wrappingKey };
  } finally {
    key.fill(0);
  }
}
