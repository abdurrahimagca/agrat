import { defineConfig } from "orval";

export default defineConfig({
  agrat: {
    input: "./openapi.json",
    output: {
      target: "./index.ts",
      client: "react-query",
      httpClient: "fetch",
      formatter: "prettier",
      override: {
        fetch: { forceSuccessResponse: true },
      },
    },
  },
});
