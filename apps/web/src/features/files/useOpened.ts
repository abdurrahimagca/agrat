import { useEffect, useState } from "react";
import { type OpenAccount, useOpenAccount } from "@/features/auth/device";

/** Opens a file while it's on screen, and lets go of it after. `open` and `release` don't change. */
export function useOpened<Opened>(
  id: string,
  open: (account: OpenAccount, id: string) => Promise<Opened>,
  release: (opened: Opened) => void,
) {
  const account = useOpenAccount()!;
  const [opened, setOpened] = useState<Opened>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let closed = false;
    const opening = open(account, id);
    opening.then(
      (opened) => closed || setOpened(opened),
      () => closed || setFailed(true),
    );
    return () => {
      closed = true;
      setOpened(undefined);
      opening.then(release, () => {});
    };
  }, [account, id, open, release]);

  return { opened, failed };
}
