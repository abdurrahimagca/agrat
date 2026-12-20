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
cp apps/worker/.dev.vars.example apps/worker/.dev.vars   # local sign-in as DEV_USER_EMAIL
bun run --filter @agrat/worker migrate:local
bun run --filter @agrat/web build                        # the Worker serves apps/web/dist
bun run dev                                              # Worker on :8787, Vite on :5173
bun test
```

Locally there's no Cloudflare Access: requests to `localhost` sign in as `DEV_USER_EMAIL`. This works only when `ENVIRONMENT=development` is set in `.dev.vars`, and that file is never deployed.

## Deploy

Every push to `main` is checked, tested, built and deployed by GitHub Actions (`.github/workflows/ci.yml`). Pull requests only run the checks.

One-time setup:

1. Create the database and bucket: `bunx wrangler d1 create agrat` (put the id in `apps/worker/wrangler.jsonc`) and `bunx wrangler r2 bucket create agrat-files`.
2. Add a custom domain to the Worker.
3. In Zero Trust, create an Access application for that domain. Allow your email, and add a Bypass policy for `/share/*`.
4. Put the team domain and the application's AUD tag in `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD` in `wrangler.jsonc`. None of these values are secrets.
5. Create a Cloudflare API token with **Workers Scripts: Edit**, **D1: Edit**, **Workers R2 Storage: Edit** and **Workers Routes: Edit** (only needed for the custom domain).
6. In the GitHub repo, add the secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` under a `production` environment.

Migrations run before each deploy, so they must stay backward compatible with the running Worker.

## License

[MIT](LICENSE)
