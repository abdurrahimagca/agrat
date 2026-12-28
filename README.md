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
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli --version 0.2.131 --locked
bun files:build
bun run dev
```

Run `bun files:build` again after changing `crates/files`. It generates the
browser module and types used by `bun run check` and `bun run test`.

Vite serves the app on port 5173 and passes API requests to the Rust API on port 3000,
which has to be running to sign in. Set `API_URL` if it's elsewhere. Create an account
with a code from `bun api:invite`.
Inbox and Library are always there. New folders and notes
are encrypted in IndexedDB and sync through Postgres. Choose **New → Upload**
to add a file up to 32 MiB. The app stores encrypted chunks in S3.
Rename, move or delete a file from its menu in the sidebar.
Notes have headings, lists, to-dos, dividers, bold, italic, code and highlights. Use the
**+** menu, the toolbar on selected text, or type `#`, `##`, `-`, `1.`, `[]` or `---`.
Tables, images and quotes from files are still pending.
Drawing strokes are still pending.
PDF and EPUB files open in a reader with search, contents, themes and page layouts.

The app is in `apps/web/src`:

- `app` has the pages (`router.tsx`), the sidebar and the styles every screen shares.
- `features` has a folder for each part: `auth`, `settings`, `files`, `notes`, `reader` and `keys`. Its screens,
  logic, styles, texts and tests are all in there.
- [Zustand](https://zustand.docs.pmnd.rs) stores hold what's on screen: `files/library.ts` the files,
  `files/layout.ts` the sidebar and focus mode, `reader/settings.ts` how files look. Only the
  last two are partly kept in localStorage, because file names are secret. The text of a note is
  never in a store. It stays in its Loro document.
- `components` are the shared ones, built on [Base UI](https://base-ui.com) and styled with
  the design tokens. `Icon.tsx` is the only file that imports [Hugeicons](https://hugeicons.com).
- `i18n` sets up [i18next](https://www.i18next.com). The app is in English and Turkish, and starts
  in the browser's language. Texts are in the `locales` folder of each feature. A text missing
  in Turkish fails the type check.

Routing uses TanStack Router. Signup and recovery keep their steps inside one page, because what
they hold is secret and must stay out of the URL. TanStack Query holds what the server says,
including who is signed in. See `features/auth/device.ts` for local unlock.
Axum serves `index.html` for every path that isn't a file or part of the API.

To serve the built app and API on one origin, run `bun run build` then `bun api:dev`.
Open http://127.0.0.1:3000. Axum reads `apps/web/dist` relative to the working directory.
Rebuild after changing the frontend.

With that server running, install Chromium once with `cd apps/web && bunx playwright install chromium`
and run `bun run smoke` from that directory. Set `WEB_URL` for a different origin
and `SCREENSHOTS` to a folder to save a picture of each account screen. It creates accounts
in the local database and waits for a new authenticator code, so it takes a few minutes.

## Deployment

Every push to `main` runs the CI checks, builds the image in `Dockerfile` and pushes it to
`ghcr.io/abdurrahimagca/agrat`. The deploy job then calls the webhook in the `DEPLOY_WEBHOOK_URL`
secret, and Dokploy pulls the `main` tag and serves it at https://agrat.space. Migrations run when
the API starts. To roll back, set the image tag in Dokploy to an older commit's SHA. That doesn't
undo migrations.

The app needs these variables in Dokploy:

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | The Postgres in the same Dokploy project |
| `AUTH_SECRET` | `openssl rand -hex 32`. Keep a copy elsewhere: without it nobody can sign in, even with a database backup |
| `S3_ENDPOINT` | `https://<account ID>.r2.cloudflarestorage.com`, without the bucket |
| `S3_BUCKET` | `agrat-prod` |
| `S3_REGION` | `auto` |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | An R2 key that can read and write that bucket |

Run `invite` in the app's container for a signup code.

To build the image locally, run `bun api:prepare` and then `docker build -t agrat .`.

## Offline use

Use the production build on HTTPS or localhost. Open it once online and sign in.
After the service worker finishes installing, the app can start offline at the
same origin, including on a note URL. The development server skips this cache.
The service worker only caches the static app, fonts and WebAssembly.

Use **Personal → Lock** or reload to drop the open keys. Enter the account
password to reopen the library on this browser. The password works offline
because the browser stores a locked account key, username, user ID, session ID
and key version in localStorage. Someone who copies that data can try password
guesses offline. An offline browser cannot learn of a remote sign-out or
password change until it reconnects.

Sign-out clears the local unlock information. A new online sign-in to the same
account restores access to the encrypted files on that browser. Account deletion
also removes that account's local files on the current browser. Other browsers
may still have copies.

Each new note or folder has a random file key. IndexedDB stores encrypted
metadata (including name, type and parent), encrypted text, the wrapped key,
the key version, owner and file IDs and a revision ID. An edit from a stale
tab merges with the newer save instead of overwriting it. The app saves each change as a
whole note encrypted on the device.

## Encrypted sync

Open the library on another browser and sign in to the same account. The
sidebar shows sync status. Click it to sync immediately. Each save commits
locally first. The unlocked library checks for changes on startup, after a
pause in typing, on focus, on reconnect and every 15 seconds while idle.
Wait for **Synced** before clearing site data or switching devices. Offline
edits survive a reload, lock or sign-out on the same browser. Only the local
copy exists until a successful upload. Sync keeps the latest snapshot and
does not provide version history or backups.

The browser uses session-protected endpoints. The service
worker never caches their responses.

- POST `/sync/list` returns file IDs, revision UUIDs and generations.
- POST `/sync/read` returns a wrapped key and encrypted snapshot.
- POST `/sync/write` checks the account key version and previous revision
  before replacing the snapshot. New files start at generation 1. Retrying
  the current revision leaves it unchanged.

The snapshot is a UTF-8 JSON object with `id`, `revision`, `generation`,
`entry` (name, kind and parent) and `text`. The device seals it as content
record 1 with the file key. The API receives Base64 for the wrapped key
and encrypted snapshot. Postgres stores the decoded bytes. The server sees
account and file IDs, revision identifiers, key versions, generations, sizes
and timing. The maximum encrypted snapshot size is 4 MiB. Larger edits stay
local and show a sync error.

Each browser remembers the last acknowledged revision and any upload still
awaiting acknowledgement. A stale write triggers another comparison. If both
devices changed the same note, the browser imports the two encrypted
snapshots into Loro after decrypting them locally. Notes use one Loro text
named `body`. Opening it migrates plain text, using the file ID
as the shared origin. The encrypted JSON contains that origin and the Base64
Loro snapshot alongside the current text. The history in the snapshot can
include previously deleted text. Each sync transfers a full snapshot, so
the 4 MiB limit applies to the entire encoded document.

Shared histories merge automatically. When histories are incompatible the
receiver preserves a separate conflict copy. An open editor follows the same
rules when a sync or another tab changes its note.

A note is a list of lines. Each ends in a line break, and that character holds what the line is:
`kind`, `indent` and `checked`. Bold, italic, code and highlight mark a range of the text. So
`text` stays readable on its own, and changing a line into a heading never moves its text.
ProseMirror shows the lines, and `features/notes/flat.ts` turns them into the Loro text and back.
Undo comes from Loro, and only takes back edits made on this device. Pages are only a matter of
display: `features/notes/pages.ts` moves the rows that don't fit to the next page, so the same
note has other page breaks on a phone.

### Renaming, moving and deleting

The name and folder are in the encrypted snapshot too. Each browser remembers the ones it
last synced, so a rename on one device and a move or an edit on another all stay. If two
devices rename the same file, the last one to sync wins.

A deleted file leaves an encrypted snapshot that only says `deleted`, with the next
generation, so the server can't pass a file off as deleted. `/sync/write` with
`deleted: true` stores it in place of the old one and removes the uploaded chunks. Every
device keeps the file's ID, key and revisions, to not bring it back. There is no trash.

- An edit to a note that was deleted elsewhere is kept as a new note.
- Deleting a file that changed elsewhere first brings back the changed one.
- Files whose folder is gone show up in the Inbox. So do folders that two devices moved
  into each other.

### Uploaded files

The content of a file never changes. Download a copy to edit in another application. PNG, JPEG, GIF, WebP, AVIF and plain
text open in the app. Other formats have a download link.

The browser encrypts chunks of up to 1 MiB as content records starting at
index 2. Even an empty file has one authenticated chunk. File size, name,
MIME type and folder are in the encrypted snapshot. The API sees the chunk
count and ciphertext sizes. Each device downloads the full file to support
offline viewing. The current limit is 32 chunks per file.

- POST `/sync/progress` returns the next chunk index.
- POST `/sync/upload` appends one encrypted chunk to a server-assigned S3
  path. After all chunks arrive, `/sync/write` publishes the snapshot.
- POST `/sync/download` reads a published chunk. The browser verifies every
  chunk before adding the file to its library.

Deleting a file or account attempts S3 cleanup in the background. There is no durable
cleanup queue yet. Failed cleanup and abandoned transfers can leave encrypted
objects behind.

Clients check the encrypted revision against the advertised revision, and
reject missing or older known generations. This cannot detect a server
withholding changes the device has never seen. Shared spaces
and key rotation will need additional protocol support.

### Reading

`features/reader` shows PDFs with [PDF.js](https://mozilla.github.io/pdf.js/) and EPUBs with
[foliate-js](https://github.com/johnfactotum/foliate-js). `engines.ts` adds the files these
load by themselves to the build, in a folder named after their content. The service worker caches
the larger ones when they're first used, and keeps them when only the app changes.

A scanned page is shown right away. [Tesseract](https://github.com/naptha/tesseract.js) then
reads its text in a worker on the device, in English and Turkish, one page at a time and
starting with the page on screen. Other pages are only read when they're opened or for a search.
The first scan loads about 9 MB, so open one online before reading scans offline.
A page that already has some real text, like a stamp, isn't read. Pages scanned sideways are read badly.

The place in a file and the text of its scanned pages are encrypted with the file's key, as
content records 3 and 4. They stay on the device and are deleted with the file. They don't sync yet.

An EPUB is a set of web pages, shown in frames with the app's own origin. The
policy in `apps/web/content-security-policy.txt` keeps their scripts from running and their
pictures from loading from other servers. It's in `index.html`, also in development, and the API
sends it as a header. `features/reader/book/clean.ts` takes out what would connect to another
server before the policy is asked. This was only tested in Chromium.

## Rust API

Install Rust with rustup, Bun, Node.js 24 for Orval and Docker Compose.
`rust-toolchain.toml` pins the Rust version.
From the repository root, start the local services and API with

```sh
bun install --frozen-lockfile
cargo install sqlx-cli --version 0.8.6 --locked --no-default-features --features postgres,rustls
bun api:prepare
bun api:dev
```

If port 5432 is taken, set `AGRAT_POSTGRES_PORT` in your shell before running
the API commands. Use the same value for preparation, development and tests.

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

### Changing the API

Edit [the OpenAPI 3.1 contract](packages/api-spec/openapi.yml) first, then add the
route in `api/mod.rs` with a handler named after its `operationId`. Cargo generates
the Rust request and response types with [typify](https://github.com/oxidecomputer/typify),
and a contract test fails if an operation has no route. Orval reads the same file during `bun install`, including in CI. After editing
the contract, refresh the ignored TypeScript client and check both sides.

```sh
bun api:client
bun run --filter @agrat/api-client check
cargo check --locked
```

Import `useHealth` and `useReady` from `@agrat/api-client` under a TanStack
`QueryClientProvider`. Requests use the same origin. HTTP errors reject the query.
Stop both services with `bun api:down`. Named volumes retain the data.

Axum handlers own extraction, HTTP errors,
headers and cookies. A session-protected operation declares security in OpenAPI
and takes a `Session` extractor. The contract tests check anonymous access.

### Rust modules

The API runs as one process. Workflows such as `signup/`, `signin/`,
`recovery/` and `account/` sit beside `user/`, `device/`, `attempts/`, `invite/`, `enrollment/`, `session/`
and `auth/` in `apps/api/src`. Each module exposes its operations through
`mod.rs` and keeps its repository private.
The initiating workflow passes a transaction to the operations it calls.
For example, sign-in checks credentials with `auth`, resolves a device and
issues a session before committing. The `/auth` HTTP routes stay grouped
together in `api/` regardless of which module handles each request.

Reusable Rust libraries live in `crates/`. The `agrat-totp` crate generates
authenticator secrets and verifies time-based codes. Account-specific policies
such as replay prevention and lockouts stay in the API. Run
`cargo test -p agrat-totp` independently of Postgres or API preparation.

### Changing queries

Keep each application query in a single SQL file. Each module owns its queries in
`apps/api/src/<module>/repository/sql/`. Its private `repository/mod.rs` uses SQLx's
checked `query_file!`, `query_file_as!` and `query_file_scalar!` macros.

Run `bun api:prepare` on a fresh checkout and after query or migration changes.
It starts Postgres, applies migrations and generates ignored `.sqlx/` metadata
for offline builds. CI runs the same command before Clippy and tests.
Commit the SQL sources and migrations only.

### Accounts

Choose a pseudonymous username (3–32 ASCII letters, digits or underscores,
stored lowercase). Sign-in requires a password and a fresh authenticator code.
The internal UUID stays private. No email, real name or phone is required.
A signup invite works once within seven days. Print one with

```sh
bun api:invite
```

Start with `POST /auth/signup` or `POST /auth/recovery`. Finish within 15 minutes
at `POST /auth/enrollment` with a new authenticator code, password credential and
fresh recovery credentials. Recovery replaces the old credentials and ends all
previous sessions. Login and recovery have independent failed-attempt cooldowns.
Names without an account get the same login cooldown, so it doesn't reveal which
usernames exist. Login counts start over a day after the last wrong try.

Use `apps/web/src/features/keys/password.ts` to derive the password credential. Every client must use the
same Argon2id settings and salt, because the server can't tell if one skips them.
Changing them changes everyone's credentials.
Argon2id runs in JavaScript. Browsers that turn off the JIT, like Cromite unless a site is allowed,
take about 60 times longer and have no WebAssembly, which files need. The forms say so.
`apps/web/src/features/keys/beforeCode.ts` keeps the derived credential and asks for another
code if the first may have expired meanwhile.
`apps/web/src/features/keys/passphrase.ts` refuses passwords and answers that are easy to guess and suggests
passphrases. It works on the device and loads its word lists only when needed.

A device that signed in before has its own login cooldown, so strangers who lock the
account can't lock out its owner. Browsers prove this with a cookie. Native apps keep
`device_token` after signing out and send it with the next sign-in. A device is forgotten
after 400 days without a sign-in, after a recovery, or when its session is ended from
another device. Signing in again on a device ends its previous session.

Use `apps/web/src/features/keys/recovery.ts` to create the kit and derive credentials locally.
Save the username, random key and custom question together. Keep the answer
separate. Choose several unrelated words (at least 20 characters). A predictable
answer leaves a stolen kit at risk. Send only the nested `recovery` credentials.
Treat derived credentials as secrets and exclude them from logs and caches.

Recovery needs the kit and the secret answer, whether the password, the authenticator
or both are lost. Only wrong answers alongside a correct kit count towards its cooldown,
so knowing a username isn't enough to block recovery.

To replace a kit, sign in and call `POST /auth/recovery/rotate` with the password
credential, a fresh TOTP code and new recovery credentials. This cancels pending
recovery.

`POST /auth/password` changes the password and forgets every other device. The kit stays
valid. `POST /auth/account/delete` deletes the account, and its username becomes free.
Both need a session, the password credential and a fresh TOTP code.

Each account has a random account key, made on the device at signup. The server stores
two copies it can't open, one locked with the password and one with the kit and answer.
Both are encrypted again with a key from `AUTH_SECRET`, so a stolen database can't be
used to guess passwords. Someone with the secret too could still guess a weak password.
Signing in returns the first and starting a recovery the second. Recovery locks the
same key again with the new credentials, and replacing the kit changes only its copy.
`apps/web/src/features/keys/account.ts` does this for the web app. Losing the password and either
the kit or its answer means losing the key. The [file encryption library](crates/files/README.md) uses this key.
See [Offline use](#offline-use) for the browser storage model.

`AUTH_SECRET` is 64 lowercase hex characters, for example from `openssl rand -hex 32`.
Locally the startup script generates it in `apps/api/.env.auth-secret`. In production,
back it up apart from the database. Without it nobody can sign in or recover an account.

Web clients get the session in a `Secure` cookie, so serve the app over HTTPS.
Browsers other than Safari also accept it on localhost.

### S3-compatible storage

For another provider, set `S3_ENDPOINT` to the HTTPS origin without a bucket
or path, `S3_REGION` to the signing region, and `S3_BUCKET`
to a private, pre-created bucket. Supply `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY`
as server secrets scoped to read, write and delete objects in that bucket.
The provider must support path-style requests. The API proxies encrypted
chunks over the same origin. Browser clients need no bucket credentials or
CORS policy. The readiness probe only checks Postgres.

## License

[MIT](LICENSE)
