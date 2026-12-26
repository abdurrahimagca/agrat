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

### Worker API

The existing Cloudflare API is available separately on port 8787.
Wrangler needs the built React assets for local static hosting.

```sh
cp apps/worker/.dev.vars.example apps/worker/.dev.vars
bun run --filter @agrat/worker migrate:local
bun run build
bun run --filter @agrat/worker dev
```

Locally there's no Cloudflare Access: requests to `localhost` sign in as `DEV_USER_EMAIL`. This works only when `ENVIRONMENT=development` is set in `.dev.vars`, and that file is never deployed.

## Rust API

The new API runs alongside the Worker. Install Rust with rustup, Bun and Docker Compose.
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
or path, `S3_REGION` to the signing region (use `auto` for R2), and `S3_BUCKET`
to a private, pre-created bucket. Supply `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY`
as server secrets scoped to read, write and delete objects in that bucket.
The provider must support path-style requests. For browser transfers, allow
GET and PUT from the app origin in the bucket CORS policy.

The storage module signs five-minute PUT and GET URLs for encrypted chunks.
Retries use the same upload UUID and chunk index. A PUT link permits replacement
until it expires. Keep URLs out of logs. No HTTP route issues links yet.
Before exposing them, check authentication and ownership and enforce upload
finalization. The readiness probe only checks Postgres.

## Deploy

The Cloudflare Worker serves the React preview from `apps/web/dist`.
This workflow does not deploy the Rust API.

Every push to `main` is checked, tested, built and deployed by GitHub Actions (`.github/workflows/ci.yml`). Pull requests only run the checks.

One-time setup:

1. Create the database and bucket with `bunx wrangler d1 create agrat` and `bunx wrangler r2 bucket create agrat-files`. Put the database id in `apps/worker/wrangler.jsonc`, and say no when Wrangler offers to edit the config, because the bindings are already there.
2. Add a custom domain to the Worker.
3. In Zero Trust, create an Access application for that domain. Allow your email, and add a Bypass policy for `/share/*`.
4. Put the team domain and the application's AUD tag in `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD` in `wrangler.jsonc`. None of these values are secrets.
5. Create a Cloudflare API token from the **Edit Cloudflare Workers** template, and add **Account → D1 → Edit**.
6. In the GitHub repo, add the secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` under a `production` environment.

Migrations run before each deploy, so they must stay backward compatible with the running Worker.

## License

[MIT](LICENSE)
