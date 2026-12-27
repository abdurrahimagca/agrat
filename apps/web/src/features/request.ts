// AbortController also works on browsers without AbortSignal.any or .timeout.
// Keep the deadline active until the client has read the response body.
export async function withTimeout<T>(
  parent: AbortSignal,
  ms: number,
  request: (options: { signal: AbortSignal }) => Promise<T>,
): Promise<T> {
  if (parent.aborted) throw parent.reason;
  const controller = new AbortController();
  const cancel = () => controller.abort(parent.reason);
  parent.addEventListener("abort", cancel, { once: true });
  const timer = setTimeout(() => {
    controller.abort(new DOMException("Request timed out", "TimeoutError"));
  }, ms);
  try {
    return await request({ signal: controller.signal });
  } finally {
    clearTimeout(timer);
    parent.removeEventListener("abort", cancel);
  }
}
