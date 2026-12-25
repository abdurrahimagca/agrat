import { expect, spyOn, test } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
import { getReadyQueryOptions } from "./index";

test("readiness reports an outage and recovers on the next request", async () => {
  const fetch = spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(new Response(null, { status: 200 }));
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  try {
    const options = getReadyQueryOptions();
    await expect(client.fetchQuery(options)).rejects.toMatchObject({
      status: 503,
    });
    expect(client.getQueryState(options.queryKey)?.status).toBe("error");
    expect((await client.fetchQuery(options)).status).toBe(200);
    expect(fetch.mock.calls[0][0]).toBe("/ready");
  } finally {
    fetch.mockRestore();
    client.clear();
  }
});
