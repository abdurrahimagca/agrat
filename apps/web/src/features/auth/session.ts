import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  currentSession,
  getCurrentSessionQueryKey,
  type SignedIn,
  useLogout,
} from "@agrat/api-client";
import { Problem } from "@/i18n/problem";
import { forget, openAccount, remember, remembered } from "./device";

async function checkSession(signal: AbortSignal) {
  try {
    const request = remembered()
      ? AbortSignal.any([signal, AbortSignal.timeout(5000)])
      : signal;
    const { data } = await currentSession({ signal: request });
    return { ...data, offline: false };
  } catch (error) {
    if (signal.aborted) throw error;
    const status = (error as { status?: number }).status;
    if (status === 401) {
      forget();
      return null;
    }
    const local = remembered();
    if (
      local &&
      (error instanceof TypeError ||
        (error instanceof DOMException && error.name === "TimeoutError") ||
        (status && status >= 500))
    )
      return { ...local, offline: true };
    throw error;
  }
}

export function useSession() {
  const client = useQueryClient();
  const queryKey: readonly unknown[] = getCurrentSessionQueryKey();
  const session = useQuery({
    queryKey,
    queryFn: ({ signal }) => checkSession(signal),
    retry: false,
    staleTime: 60_000,
    networkMode: "always",
    refetchOnReconnect: "always",
  });

  return {
    ...session,
    async signedIn(signed: SignedIn, key: CryptoKey) {
      await client.cancelQueries({ queryKey });
      const { data } = await currentSession().catch(() => {
        throw new Problem("auth:cookieBlocked");
      });
      if (
        data.session_id !== signed.session_id ||
        data.account_key_version !== signed.account_key_version
      )
        throw new Problem("auth:signInAgain");
      remember(data, signed);
      openAccount(data, key);
      client.removeQueries({ predicate: (q) => q.queryKey[0] !== queryKey[0] });
      client.setQueryData(queryKey, { ...data, offline: false });
    },
    async signedOut() {
      forget();
      await client.cancelQueries({ queryKey });
      client.setQueryData(queryKey, null);
      client.removeQueries({ predicate: (q) => q.queryKey[0] !== queryKey[0] });
    },
  };
}

export function useSignOut() {
  const { signedOut } = useSession();
  return useLogout({
    mutation: {
      onSettled: async (_, error) => {
        if (!error || error.status === 401) await signedOut();
      },
    },
  });
}
