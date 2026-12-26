# aint gonna read all that

> One editor for every file. Read, write and draw in place. Connect files with permanent links.

Short name: **agrat**.

The product, design and architecture docs are in Notion. The design tokens are in [`packages/tokens/tokens.css`](packages/tokens/tokens.css).

Status: pre-alpha.

## Development

The React and TypeScript app in `apps/web` uses the [web design](https://app.notion.com/p/43e5a910512381d29de8fe92dd1f3cc1).
Run these commands at the repository root.

```sh
bun install --frozen-lockfile
bun run dev
```

Vite serves the preview on port 5173 and proxies health checks to the Rust API on port 3000.
The sample library works without the API. New notes and folders disappear on refresh.
Draw previews the canvas layout. Editing, drawing strokes and uploads are still pending.

To serve the built app and API on one origin, run `bun run build` then `bun api:dev`.
Open http://127.0.0.1:3000. Axum reads `apps/web/dist` relative to the working directory.
Rebuild after changing the frontend.

With that server running, install Chromium once with `cd apps/web && bunx playwright install chromium`
and run `bun run smoke` from that directory. Set `WEB_URL` for a different origin.

## Rust API

Install Rust with rustup, Bun and Docker Compose.
`rust-toolchain.toml` pins the Rust version.
From the repository root, start the local services and API with

```sh
bun install --frozen-lockfile
bun api:dev
```

The API applies pending SQLx migrations before listening on `127.0.0.1:3000`.
Set `API_ADDR` to override the address. `GET /health` checks the process.
`GET /ready` returns 200 when Postgres responds within two seconds and 503 otherwise.

The startup script runs Postgres and SeaweedFS on loopback and creates a private
local S3 bucket. It generates a local password in the ignored file `apps/api/.env.s3-secret`.
`bun api:test` starts the same services automatically. The tests create a disposable
database and write and delete a randomly named object in the local bucket.

```sh
cargo fmt --all --check
cargo clippy --locked --workspace --all-targets -- -D warnings
bun api:test
```

Each domain in `apps/api/src` has a `routes.rs` with its own `router()`, merged in `lib.rs`.
Register handlers with `routes!` so they also appear in the OpenAPI document. Shared
dependencies live in `AppState`, and `config.rs` reads all environment variables.

After changing the API, regenerate and commit the OpenAPI document and Orval React Query
client in `packages/api-client`. Generation works without a running server or database.

```sh
bun run --filter @agrat/api-client generate
bun run --filter @agrat/api-client check
```

Import `useHealth` and `useReady` from `@agrat/api-client` under a TanStack
`QueryClientProvider`. Requests use the same origin. HTTP errors reject the query.
Stop both services with `bun api:down`. Named volumes retain the data.

### S3-compatible storage

For another provider, set `S3_ENDPOINT` to the HTTPS origin without a bucket
or path, `S3_REGION` to the signing region, and `S3_BUCKET`
to a private, pre-created bucket. Supply `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY`
as server secrets scoped to read, write and delete objects in that bucket.
The provider must support path-style requests. For browser transfers, allow
GET and PUT from the app origin in the bucket CORS policy.

The storage module signs five-minute PUT and GET URLs for encrypted chunks.
Retries use the same upload UUID and chunk index. A PUT link permits replacement
until it expires. Keep URLs out of logs. No HTTP route issues links yet.
Before exposing them, check authentication and ownership and enforce upload
finalization. The readiness probe only checks Postgres.

## License

[MIT](LICENSE)
