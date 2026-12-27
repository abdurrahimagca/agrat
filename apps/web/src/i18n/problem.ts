import type { ParseKeys } from "i18next";

type Key = Extract<
  ParseKeys<["shared", "keys", "auth"]>,
  `${"keys" | "auth"}:${string}`
>;

/** An error to show to the person. Its message is a translation key. */
export class Problem extends Error {
  declare message: Key;

  constructor(key: Key) {
    super(key);
  }
}
