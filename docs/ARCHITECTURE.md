# Architecture

_Draft v0, 2026-12-20._

## Decisions

| Area | Decision |
|---|---|
| Language | TypeScript for the web app, Worker and CLI |
| UI | Svelte 5 for the web app, with [Bits UI](https://bits-ui.com) for the behaviour of menus, dialogs and similar controls |
| Backend | One Cloudflare Worker (Hono) on a personal account. See [API](#api) |
| Auth | Cloudflare Access in front of the app. The Worker trusts only verified Access JWTs |
| Users | Multi-user from day one. Each person has a private library |
| File storage | R2. A `Storage` interface leaves room for a Google Drive adapter later |
| Data | D1 (SQLite): file tree, annotations, anchors, links, shares, full-text search (FTS5) |
| Native | Real native apps, not a web wrapper. Their clients are generated from `apps/worker/openapi.json` |
| CLI | `agrat`, a single binary compiled with Bun |
| MCP | `agrat mcp`, a stdio server inside the CLI |
| Sharing | `/share/<slug>` links on the same domain, public or password-protected. Visitors can read and, if the owner allows it, comment |
| Offline | Online with a local cache in v1, no offline editing |
| Collaboration | No shared Spaces in v1. Each library is private, and sharing happens only through share links |

## Repo layout

```
apps/
  worker/   Hono API, D1 migrations, R2, serves the web build as static assets
  web/      Svelte app
packages/
  tokens/   design tokens (from docs/design/tokens.css)
```

## API

The Worker is grouped by feature. Each feature folder holds everything for it:

```
apps/worker/
  migrations/  SQL for D1, generated from db/schema.ts
  index.ts     mounts each feature's routes under /api and exports AppType
  db/          schema.ts: every table, written once
  lib/         shared pieces: http.ts (input, doc), errors.ts (Failure), schemas.ts, openapi.ts, id.ts
  auth/        Access JWT check, the requireUser middleware, first sign-in
  account/     GET /me, and the reader settings
  spaces/      spaces
  items/       the file tree, and where you stopped reading each file
  files/       uploading files, serving their bytes, and running HTML files as pages
  test/        cross-cutting tests: schema drift, OpenAPI, the test client
```

A feature folder has the same four files. (`files/` splits its service in two: `upload.ts` and `content.ts`.)

- **`schemas.ts`:** zod schemas for its inputs and responses, derived from the tables with drizzle-zod (`createSelectSchema(items).pick(...)`). They validate requests, type what the service returns, and generate the OpenAPI document. Each schema and its type share a name: `export type Item = z.output<typeof Item>`.
- **`service.ts`:** what the feature does, as named functions that take the database and return schema types. Features call each other's services, never each other's routes.
- **`routes.ts`:** a Hono app of thin handlers. Each one has `doc()` for OpenAPI, `input()` for validation, one service call, and `c.json()`.
- **`<feature>.test.ts`:** runs inside workerd with local D1 (`@cloudflare/vitest-plugin`) and calls the API through the same typed client as the web app.

Across features:

- **Tables are written once,** in `db/schema.ts`. Change it, run `bun run db:generate --name <change>` in `apps/worker`, and commit the SQL file it writes to `migrations/`. Wrangler applies it on deploy like any other migration. `bun run check` fails if the schema has changes without a migration.
- **Baseline:** `0001_init.sql` predates Drizzle and is recorded as already applied in `migrations/meta/`, so only changes after it get generated. It also holds the FTS5 search table, which Drizzle can't describe. Its UNIQUE constraints are inline while Drizzle names them as indexes, so a future migration that drops one of those would need a hand edit.
- **Queries** use Drizzle, with no SQL strings. Raw SQL is only for what Drizzle can't express, such as FTS5 search.
- **Errors:** services and middleware throw `Failure(status, code)`, with a code from the `ErrorCode` list in `lib/schemas.ts`. Every error is `{ "error": code }`, and invalid input answers 400 with `issues` naming each failing field.
- **Web client:** `apps/web/lib/api.ts` uses Hono's `hc` with the exported `AppType`, so paths, inputs and responses are checked by the compiler. `call()` returns the JSON or throws `ApiError`.
- **Native clients:** `apps/worker/openapi.json` is generated with `bun run openapi` (in `apps/worker`) and committed. `test/openapi.test.ts` fails when it's stale. The live copy is at `/api/openapi.json`.

The web app is a few small Svelte components in `apps/web`:

```
App.svelte           finds out who is signed in
lib/Library.svelte   the main screen, and the only component that loads or creates anything besides App
lib/Spaces.svelte    the menu that switches spaces
lib/Section.svelte   Inbox or Library: title, menu to add things, tree
lib/Tree.svelte      one level of the file tree
lib/NameInput.svelte asks for the name of something new
lib/Message.svelte   a centered message with Retry
lib/FileView.svelte  picks the viewer for a file's format
lib/viewers/         Frame.svelte (name, tools and focus mode around every file) and the image and HTML viewers
lib/reader/          the reader for books and text, see Reading below
lib/editor/          the editor for notes, Markdown and text, see Writing below
lib/uploads.svelte.ts the files being uploaded; upload.ts sends one, UploadList.svelte shows them
lib/drop.ts          lets files be dropped on an element
lib/ui/              reusable controls styled with our tokens, such as Menu.svelte (built on Bits UI) and Zoom.svelte
app.css              styles shared by every component, such as .btn and .field
```

Only `lib/ui/` imports Bits UI. Everything else uses the finished controls, so screens need little CSS of their own.

To add a feature: make a folder with `schemas.ts`, `service.ts`, `routes.ts` and a test, mount its routes in `index.ts`, then run `bun run openapi` and commit the result.

## Auth

```
browser ──► Cloudflare Access ──► login (Google / one-time email code) ──► Worker
CLI, MCP, native ──► Access service token or `cloudflared access login` ──► Worker
anyone ──► /share/* (Access bypass) ──► Worker checks the share's own rules
```

- **People:** managed in an Access policy (emails, domains, groups). Free for up to 50 users.
- **Identity:** the Worker verifies `Cf-Access-Jwt-Assertion` against the team's public keys and the application's audience tag, then reads the email from it. The first request from a new email creates the user row.
- **Service tokens:** each token maps to exactly one user in the `tokens` table.
- **Lockdown:** the `workers.dev` route is disabled. Every non-share route verifies the JWT, even behind Access.

## Data model

The schema lives in [`apps/worker/db/schema.ts`](../apps/worker/db/schema.ts). Migrations in [`apps/worker/migrations/`](../apps/worker/migrations/) are generated from it.

- **Users vs identities:** `users` holds the person and `identities` holds their login methods (`cf_access` today, `google`/`github`/`email` later). Moving from Access to public accounts adds identity rows, and data stays on the same user id.
- **Account linking:** a new login only links to an existing user through a *verified* email.
- **`api_tokens`:** our own tokens for the CLI, MCP and native apps, so they survive the move away from Access.
- **Uploads:** `POST /files` takes a file as the request body, with its name and destination in the query. The Worker streams it to R2, then creates the item with its first version. Files can be up to 100 MB, which is Cloudflare's request limit on the Free plan. Larger ones would need signed R2 URLs.
- **File types:** a file's content type comes from its extension (`files/formats.ts`), never from the uploader. Files are served as downloads with a sandboxing `Content-Security-Policy`, so an uploaded page can't run as part of the app.
- **R2 keys:** `u/<user_id>/<item_id>/<version_id>`. Objects are never overwritten: every save is a new object and a new `item_versions` row.
- **Saving text:** `PUT /items/:id/content` takes the ETag of the version being edited in `If-Match`, and answers 412 if another one was saved since. The editor saves every two seconds, so a save replaces the last version until that's ten minutes old. The version a file was uploaded with is always kept.
- **Anchors** store several selectors so they survive reflow: position, a text quote with prefix and suffix, and a structural path.
- **Ownership:** every query is scoped by `user_id`.
- **Guest comments** are annotations with `author_guest_id` set.

## Sharing

- **Slugs:** 128-bit random, URL-safe.
- **URL:** `https://<domain>/share/<slug>`, on the same domain as the app. Access has a bypass policy for `/share/*` only, and the API stays behind Access.
- **Passwords:** hashed with PBKDF2-SHA256 (WebCrypto) and a per-share salt. A correct password sets an HMAC-signed cookie scoped to `/share/<slug>`. Failed attempts are rate-limited per IP and slug.
- **Options:** annotations shown or hidden, download allowed or not, comments allowed or not, an expiry date, and revoke at any time.

### Guest comments

- **Who:** visitors aren't signed in. On their first comment they pick a display name, which creates a `guests` row tied to that share. A signed cookie keeps them as the same guest on that share.
- **What:** comments attach to an anchor (a passage, a region or the whole file), like the owner's own comments. Guests can't highlight or draw.
- **Spam:** Cloudflare Turnstile on the first comment, rate limits per IP and share, and a maximum comment length.
- **Owner:** sees guest comments in the app, marked as guest, and can delete them or block a guest. Turning comments off or revoking the share hides all guest comments from the share page.
- **Guests' own comments:** a guest can edit or delete their own comments while their cookie is valid.

## Reading

EPUB, MOBI, AZW3, FB2, CBZ, Markdown and TXT files all open in `apps/web/lib/reader/`, so they share themes, fonts, layouts, search and saved positions.

- **foliate-js** renders the books. It loads one chapter at a time and makes pages with CSS columns. It's pinned to a commit of the author's repo, because the package with that name on npm was published by someone else.
- **Text becomes a book.** `text.ts` splits a text file into chapters, `markdown.ts` turns Markdown into HTML, and `html-book.ts` makes either into something foliate-js can open. HTML from Markdown goes through DOMPurify first. Any format we can turn into HTML can use the same reader.
- **Looks:** `settings.svelte.ts` holds the settings and saves them to the account. `styles.ts` turns them into CSS for the book. The page inside the book is transparent, and the theme's color or picture is painted behind it.
- **Position:** an EPUB CFI, which points at the text itself, so it survives another font or screen. It's saved on the item, along with how much has been read.
- **Scripts in books don't run.** Books are shown inside the app's own origin, so `public/_headers` sets a `Content-Security-Policy` that only allows the app's own scripts. Pictures can come from any `https` site, because Markdown files often use them.
- **HTML files run as pages,** scripts included. `GET /items/:id/page` sends them with a `sandbox` policy that gives them an origin of their own, so they can't read the app, its cookies or the API, even when opened in their own tab.

## Writing

Notes, Markdown and TXT files open in `apps/web/lib/editor/`, built on [CodeMirror 6](https://codemirror.net). The file on the server is always plain text.

- **Live formatting:** `live-format.ts` styles the Markdown and hides its markup, except where the cursor is. It only changes how the text looks.
- **Commands:** `commands.ts` has the ones that add and remove markup. `formats.ts` lists them once, for the menus and the keyboard.
- **Saving:** `text-file.svelte.ts` saves every two seconds while the text changes, and when the page is left. If it can't, the footer says so and it tries again when the connection is back. If another device saved first, the user picks a version.
- **Looks:** the same themes, fonts and sizes as the reader, passed to `look.ts` as CSS variables.

## PDF

PDF files open in `apps/web/lib/pdf/`. `pdf.svelte.ts` wraps the viewer that comes with pdf.js, the one Firefox uses, and has its state as Svelte state. `PdfViewer.svelte` puts our controls around it.

- **Only what's visible is drawn.** The other pages are empty boxes of the right size, so a 900-page file costs the same as a short one. pdf.js keeps the last ten pages it drew.
- **Only what's needed is downloaded.** The Worker answers `Range` requests from R2, and pdf.js asks for 512 KB pieces.
- **The main thread stays free.** pdf.js reads the file in its own web worker.
- **Zoom is sharp but bounded.** Past 16 million pixels a page is only drawn sharply where it's visible. While pinching, the page is stretched, and it's drawn again once the fingers rest.
- **Themes tint the pages.** The page is blended with the theme's colors, and inverted in dark ones.
- **Scans are read with Tesseract,** as WebAssembly in a web worker, so files never leave the browser. `scans.svelte.ts` does this for every page in view that has no text, and gives the result to pdf.js as if it was in the file. That's why selecting, copying and searching need no code of their own. Searching reads the whole file, one page after the other. The engine takes about 250 MB of memory, so it only runs while there's something to read.
- **A page is only read once per browser.** Its text is kept in the browser's cache storage. When search across files comes, it should be saved on the server.
- **Languages:** English and Turkish, always both, because it's as accurate as knowing the right one. For another, add its `@tesseract.js-data` package and its code in `scans.svelte.ts`.
- **Position:** the page, the place on it and the zoom, as pdf.js writes them in a link (`page=3&zoom=120,0,500`).
- **Browsers:** it's the "legacy" build of pdf.js, because the normal one only runs in the newest browsers. `vite.config.ts` copies its fonts and image decoders to `/pdfjs/`, and Tesseract to `/tesseract/`. They load when a file needs them.
- **Budgets,** for a mid-range Android phone: first page under 1s, scrolling at 60fps, and under 300MB of memory for 500 pages. Not measured on a phone yet. In desktop Chromium with the CPU slowed down four times, a 516-page file shows its first page in 1.2s and scrolls at 60fps.

## Open

- [x] **Domain:** `agrat.space`, with shares at `agrat.space/share/<slug>`
- [ ] **Drive adapter:** when, and whether it's per user ("bring your own storage")
