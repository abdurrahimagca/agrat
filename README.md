# aint gonna read all that

> One editor for every file. Read, write and draw in place. Connect files with permanent links.

Short name: **agrat**.

- [Product doc](docs/PRODUCT.md): what it is, who it's for, scope
- [Design system](docs/DESIGN.md): type, color, layout, components
- [Architecture](docs/ARCHITECTURE.md): Worker, auth, storage, data model, sharing
- [Design tokens](packages/tokens/tokens.css) and the [design system page](docs/design/system.html)

Status: pre-alpha.

## Development

Requires Bun.

```sh
bun install
cp apps/worker/.dev.vars.example apps/worker/.dev.vars
bun run --filter @agrat/worker migrate:local
bun run --filter @agrat/web build
bun run dev
bun run test
```

- **`.dev.vars`:** signs you in locally as `DEV_USER_EMAIL`, and points uploads at the local bucket.
- **Web build:** the Worker serves `apps/web/dist`.
- **`bun run dev`:** starts the Worker on `:8787` and Vite on `:5173`.

Locally there's no Cloudflare Access: requests to `localhost` sign in as `DEV_USER_EMAIL`. This works only when `ENVIRONMENT=development` is set in `.dev.vars`, and that file is never deployed.

## Deploy

Every push to `main` is checked, tested, built and deployed by GitHub Actions (`.github/workflows/ci.yml`). Pull requests only run the checks.

One-time setup:

1. Create the database and bucket with `bunx wrangler d1 create agrat` and `bunx wrangler r2 bucket create agrat-files`. Put the database id in `apps/worker/wrangler.jsonc`, and say no when Wrangler offers to edit the config, because the bindings are already there.
2. Let the browser upload straight to the bucket. Run these in `apps/worker`:
   - Allow requests from the app: `bunx wrangler r2 bucket cors set agrat-files --file r2-cors.json`.
   - In the Cloudflare dashboard, create an R2 API token with **Object Read & Write** on `agrat-files` only.
   - Set three secrets with `bunx wrangler secret put <name>`: `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY` from the token, and `R2_BUCKET_URL`, which is `https://<account id>.r2.cloudflarestorage.com/agrat-files`.
3. Add a custom domain to the Worker.
4. In Zero Trust, create an Access application for that domain. Allow your email, and add a Bypass policy for `/share/*`.
5. Put the team domain and the application's AUD tag in `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD` in `wrangler.jsonc`. Neither is a secret.
6. Create a Cloudflare API token from the **Edit Cloudflare Workers** template, and add **Account → D1 → Edit**.
7. In the GitHub repo, add the secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` under a `production` environment.

Migrations run before each deploy, so they must stay backward compatible with the running Worker.

## License

[MIT](LICENSE)
