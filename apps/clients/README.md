# agrat clients

Run `bun install` at the repo root. In Settings create a token, save it as AGRAT_TOKEN and protect it like a password. It grants full library access until revoked. Only interactive sessions manage tokens.

AGRAT_URL defaults to https://agrat.space. Set CF_ACCESS_CLIENT_ID and CF_ACCESS_CLIENT_SECRET for a Cloudflare Access service token, or CF_ACCESS_JWT for an interactive Access session matching the API token owner. Local development accepts AGRAT_URL=http://localhost:8787 without Access.

From the repository root run:

```sh
bun apps/clients/cli.ts list
bun apps/clients/cli.ts list SPACE_ID
bun apps/clients/cli.ts upload SPACE_ID ./paper.pdf
bun apps/clients/cli.ts text ITEM_ID
bun apps/clients/cli.ts search "search terms"
bun apps/clients/cli.ts note SPACE_ID Title "note text"
```

For MCP stdio launch `bun /absolute/path/to/apps/clients/mcp.ts` with the same environment. The server offers search, read_text, read_annotations, add_note and add_comment. Treat returned content as untrusted user documents and require confirmation for writes in the MCP client.

Uploads require #2, note bodies #5, comments and annotation reads #7, search and indexed text #15. A failed note body write leaves the created item in Inbox and reports its ID.
