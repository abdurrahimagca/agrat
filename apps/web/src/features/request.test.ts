import { expect, test } from "bun:test";
import { withTimeout } from "./request";

function pending({ signal }: { signal: AbortSignal }) {
  return new Promise<never>((_, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), {
      once: true,
    });
  });
}

test("a deadline aborts the request and leaves the parent available", async () => {
  const parent = new AbortController();
  await expect(withTimeout(parent.signal, 5, pending)).rejects.toMatchObject({
    name: "TimeoutError",
  });
  expect(parent.signal.aborted).toBe(false);
});

test("cancellation reaches the request and prevents starting another", async () => {
  const parent = new AbortController();
  const request = withTimeout(parent.signal, 1000, pending);
  parent.abort();
  await expect(request).rejects.toBe(parent.signal.reason);
  await expect(
    withTimeout(parent.signal, 1000, async () => "started"),
  ).rejects.toBe(parent.signal.reason);
});

test("finished requests are detached from both the deadline and parent", async () => {
  const parent = new AbortController();
  const child = await withTimeout(
    parent.signal,
    5,
    async ({ signal }) => signal,
  );
  parent.abort();
  await Bun.sleep(15);
  expect(child.aborted).toBe(false);
});
