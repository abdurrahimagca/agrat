import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  currentSession,
  getCurrentSessionQueryKey,
  type SignedIn,
  useLogout,
} from "@agrat/api-client";
import { strings } from "./strings";

// The account key, still locked, so opening it needs the password.
const storageKey = "agrat-locked-key";

export const keepLockedKey = (key: string) =>
  localStorage.setItem(storageKey, key);

/** For actions that lock the account key again. */
export function lockedKey() {
  const key = localStorage.getItem(storageKey);
  if (!key) throw new Error(strings.errors.signInAgain);
  return key;
}

const unlessSignedOut = (error: Error & { status?: number }) => {
  if (error.status !== 401) throw error;
  return null;
};

/** Who is signed in, or null. */
export function useSession() {
  const client = useQueryClient();
  // The one query with its own function. Being signed out is an answer, not an error. React Query drops errors when it
  // checks again, which would close a half-finished signup on switching windows.
  const session = useQuery({
    queryKey: getCurrentSessionQueryKey(),
    queryFn: () => currentSession().then(({ data }) => data, unlessSignedOut),
    retry: false,
    // Every screen asks, but only coming back to the window should check again.
    staleTime: 60_000,
  });

  return {
    ...session,
    /** After the API signed this browser in. */
    async signedIn({ locked_account_key }: SignedIn) {
      keepLockedKey(locked_account_key);
      // Nothing from the account before may show up in this one.
      const [current] = getCurrentSessionQueryKey();
      client.removeQueries({ predicate: (q) => q.queryKey[0] !== current });
      const { data } = await session.refetch({ throwOnError: true });
      if (!data) throw new Error(strings.errors.cookieBlocked);
    },
    /** After the session ended here. */
    async signedOut() {
      localStorage.removeItem(storageKey);
      await session.refetch({ throwOnError: true });
    },
  };
}

export function useSignOut() {
  const { signedOut } = useSession();
  return useLogout({
    mutation: {
      onSettled: async (_, error) => {
        // It may have ended already, for example from another device.
        if (!error || error.status === 401) await signedOut();
      },
    },
  });
}
