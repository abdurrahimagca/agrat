import type { CurrentSession } from "@agrat/api-client";
import { useSyncExternalStore } from "react";
import type { UnlockedAccount } from "@/features/keys/file";
import {
  readLockedAccount,
  type LockedAccount,
} from "@/features/keys/lockedAccount";

const storageKey = "agrat-locked-key";
const profile = "agrat-device";

export function keepLockedKey({
  locked_account_key,
  account_key_version,
}: LockedAccount) {
  localStorage.setItem(
    storageKey,
    `${account_key_version}:${locked_account_key}`,
  );
}

export function lockedKey() {
  return readLockedAccount(localStorage.getItem(storageKey));
}

// No cookie, bearer token or unlocked key is saved here.
export function remembered(): CurrentSession | null {
  try {
    const session: CurrentSession = JSON.parse(
      localStorage.getItem(profile) ?? "null",
    );
    if (
      session?.user_id &&
      session.username &&
      session.session_id &&
      lockedKey().account_key_version === session.account_key_version
    )
      return session;
  } catch {
    /* Missing or invalid local state needs a fresh sign-in. */
  }
  return null;
}

export function remember(session: CurrentSession, locked: LockedAccount) {
  localStorage.removeItem(profile);
  keepLockedKey(locked);
  const { user_id, session_id, username, account_key_version } = session;
  localStorage.setItem(
    profile,
    JSON.stringify({ user_id, session_id, username, account_key_version }),
  );
}

export function forget() {
  lock();
  localStorage.removeItem(profile);
  localStorage.removeItem(storageKey);
}

export type OpenAccount = UnlockedAccount & { owner: string; session: string };
let current: OpenAccount | null = null;
const listeners = new Set<() => void>();
function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}

export function useOpenAccount() {
  return useSyncExternalStore(subscribe, () => current);
}

export function lock() {
  current = null;
  listeners.forEach((notify) => notify());
}

export function openAccount(session: CurrentSession, key: CryptoKey) {
  current = {
    owner: session.user_id,
    session: session.session_id,
    version: session.account_key_version,
    key,
  };
  listeners.forEach((notify) => notify());
}

// Other tabs may have signed out, changed credentials, or switched accounts.
window.addEventListener("storage", (event) => {
  if (!event.key || event.key === profile || event.key === storageKey) {
    lock();
    if (event.key !== storageKey) window.location.reload();
  }
});
window.addEventListener("pagehide", lock);
