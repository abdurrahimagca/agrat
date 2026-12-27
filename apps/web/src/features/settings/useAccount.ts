import { useNavigate } from "@tanstack/react-router";
import { useSession } from "@/features/auth/session";

/** For the screens that change the account. */
export function useAccount() {
  const { data, signedOut } = useSession();
  const navigate = useNavigate();
  return {
    username: data?.username ?? "",
    signedOut,
    back: () => void navigate({ to: "/settings" }),
  };
}
