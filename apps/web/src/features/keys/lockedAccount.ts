import { Problem } from "@/i18n/problem";

export type LockedAccount = {
  locked_account_key: string;
  account_key_version: number;
};

// Earlier browsers saved the original generation as just the locked key.
export function readLockedAccount(saved: string | null): LockedAccount {
  const match = /^(?:([1-9]\d*):)?([a-f0-9]{120})$/.exec(saved ?? "");
  const version = Number(match?.[1] ?? 1);
  if (!match || version > 0x7fffffff) throw new Problem("auth:signInAgain");
  return { locked_account_key: match[2], account_key_version: version };
}
