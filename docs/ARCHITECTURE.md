# Architecture

_Draft v0, 2026-12-20._

## Decisions

| Area | Decision |
|---|---|
| Language | TypeScript everywhere |
| UI | Svelte 5, shared by every client |
| Backend | One Cloudflare Worker (Hono) on a personal account |
| Auth | Cloudflare Access in front of the app. The Worker trusts only verified Access JWTs |
| Users | Multi-user from day one. Each person has a private library |
| File storage | R2. A `Storage` interface leaves room for a Google Drive adapter later |
| Data | D1 (SQLite): file tree, annotations, anchors, links, shares, full-text search (FTS5) |
| Native | Tauri 2 builds a Linux AppImage, a macOS app and an Android APK |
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
  native/   Tauri 2 shell around apps/web
  cli/      agrat CLI and MCP server
packages/
  core/     shared types, anchor model, API client
  tokens/   design tokens (from docs/design/tokens.css)
```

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

## Data model (first pass)

```
users        id, email, created_at
spaces       id, user_id, name
items        id, user_id, space_id, parent_id, kind (folder|file|note), name, mime, r2_key, size, sha256, created_at, updated_at
annotations  id, user_id, item_id, kind (highlight|ink|comment|image), anchor (json), body (json), author_guest_id, created_at, updated_at
guests       id, share_id, display_name, created_at
links        id, user_id, from_item_id, from_anchor, to_item_id, to_anchor
shares       id, user_id, slug, target_item_id, target_anchor, mode (public|password), password_hash, show_annotations, allow_download, allow_comments, expires_at, revoked_at
tokens       id, user_id, access_client_id, name, created_at
search       FTS5 over extracted text, scoped by user_id
```

- **R2 keys:** `u/<user_id>/<item_id>/original`. Originals are never rewritten.
- **Anchors** store several selectors so they survive reflow: position, a text quote with prefix and suffix, and a structural path.
- **Ownership:** every query is scoped by `user_id`, enforced in a single data-access layer.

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

## Open

- [ ] **Domain:** which one (shares live under `/share/` on the same domain)
- [ ] **Drive adapter:** when, and whether it's per user ("bring your own storage")
