import { Problem } from "@/i18n/problem";

// The API takes a code for at least this long after it was typed.
const codeLasts = 30_000;

/**
 * Derives the keys that are sent along with an authenticator code. Without a JavaScript JIT
 * that can take minutes, and the code expires meanwhile. This asks for another code then,
 * and keeps the keys, so the next try with the same input is immediate.
 *
 * The input and the keys are secret. They're only in memory, for the last input. Make one per
 * form and drop it with the form.
 */
export function beforeCode<Keys>() {
  let last: { input: string; keys: Keys } | undefined;
  return async (input: string[], derive: () => Promise<Keys>) => {
    const id = JSON.stringify(input);
    if (last?.input === id) return last.keys;
    last = undefined;
    const start = Date.now();
    const keys = await derive();
    last = { input: id, keys };
    if (Date.now() - start >= codeLasts) throw new Problem("keys:codeExpired");
    return keys;
  };
}
