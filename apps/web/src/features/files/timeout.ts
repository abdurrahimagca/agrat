import { withTimeout } from "../request";

// The largest base64 snapshot. Its size isn't known before a download.
export const maxTransfer = Math.ceil(4194304 / 3) * 4;

/** 15 seconds, plus the time to transfer the bytes at 32 KB/s (256 kbps). */
export const timeoutFor = (transfer = 0) => 15000 + Math.ceil(transfer / 32);

export function transferRequest<Input, Output>(
  signal: AbortSignal,
  request: (input: Input, options: RequestInit) => Promise<Output>,
  input: Input,
  transfer = 0,
) {
  return withTimeout(signal, timeoutFor(transfer), (options) =>
    request(input, options),
  );
}
