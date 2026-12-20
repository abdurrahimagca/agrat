import { timingSafeEqual } from 'node:crypto'
import { Hono } from 'hono'
import { html } from 'hono/html'
import { getCookie, setCookie } from 'hono/cookie'
import type { Env } from '../env'
import { uuidv7 } from '../id'
import { limited, passwordHash, sign, verify } from '../auth/share'

type Share = {
  id: string
  user_id: string
  target_id: string
  slug: string
  mode: string
  password_hash: string | null
  allow_comments: number
  allow_download: number
  show_annotations: number
  name: string
  format: string
  r2_key: string | null
}
type Annotation = {
  id: string
  kind: string
  body: string | null
  quote: string | null
  guest: string | null
  author_guest_id: string | null
}
export const shared = new Hono<{ Bindings: Env; Variables: { share: Share; guest: string | null } }>()

function page(title: string, body: ReturnType<typeof html>) {
  return html`<!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>${title}</title>
        <style>
          :root {
            color-scheme: light dark;
            font:
              16px/1.5 Geist,
              system-ui,
              sans-serif;
          }
          body {
            max-width: 64rem;
            margin: 2rem auto;
            padding: 0 1rem;
            overflow-wrap: anywhere;
          }
          h1 {
            font-size: 2.5rem;
            letter-spacing: -0.03em;
            font-weight: 500;
          }
          img,
          iframe {
            width: 100%;
            border: 0;
          }
          iframe {
            height: 70vh;
          }
          form,
          article {
            margin-block: 1rem;
            display: grid;
            gap: 0.75rem;
            max-width: 40rem;
          }
          article {
            border-inline-start: 2px solid;
            padding-inline: 1rem;
          }
          input,
          button,
          textarea {
            font: inherit;
            min-height: 40px;
            border-radius: 4px;
            padding-inline: 0.75rem;
          }
          button {
            cursor: pointer;
            justify-self: start;
          }
          pre {
            white-space: pre-wrap;
            font: inherit;
            font-size: 1.375rem;
          }
        </style>
      </head>
      <body>
        <main>
          <h1>${title}</h1>
          ${body}
        </main>
      </body>
    </html>`
}

shared.use('*', async (c, next) => {
  c.header('Cache-Control', 'private, no-store')
  c.header('Referrer-Policy', 'no-referrer')
  c.header('X-Robots-Tag', 'noindex, nofollow')
  c.header('X-Content-Type-Options', 'nosniff')
  c.header(
    'Content-Security-Policy',
    "default-src 'none'; frame-ancestors 'self'; base-uri 'none'; form-action 'self'; img-src 'self'; style-src 'unsafe-inline'; script-src https://challenges.cloudflare.com; frame-src 'self' https://challenges.cloudflare.com",
  )
  if (c.req.method === 'POST' && c.req.header('origin') !== new URL(c.req.url).origin)
    return c.text('Forbidden', 403)
  const slug = c.req.path.split('/')[2]
  if (!/^[\w-]{22}$/.test(slug)) return c.notFound()
  const now = Date.now()
  const share = await c.env.DB.prepare(
    `SELECT s.*,i.name,i.format,v.r2_key FROM shares s
    JOIN items i ON i.id=s.target_id AND i.user_id=s.user_id
    JOIN users u ON u.id=i.user_id AND u.deleted_at IS NULL
    LEFT JOIN item_versions v ON v.id=i.current_version_id AND v.item_id=i.id
    WHERE s.slug=? AND s.target_kind='item' AND s.revoked_at IS NULL AND i.deleted_at IS NULL
    AND (s.expires_at IS NULL OR s.expires_at>?) AND (i.expires_at IS NULL OR i.expires_at>?)`,
  )
    .bind(slug, now, now)
    .first<Share>()
  if (!share) return c.notFound()
  const secret = c.env.SHARE_SECRET || ''
  c.set('share', share)
  const path = '/share/' + slug
  if (share.mode === 'password' && (await verify(secret, slug, getCookie(c, 'share'))) !== 'open') {
    if (!secret || !share.password_hash) return c.text('Unavailable', 503)
    if (c.req.path !== path) return c.text('Locked', 401)
    if (c.req.method === 'POST') {
      const ip = c.req.header('cf-connecting-ip') || 'local'
      if (await limited(c.env.DB, 'password:' + slug + ':' + ip, 5)) return c.text('Try again later', 429)
      const { password } = await c.req.parseBody()
      if (
        typeof password === 'string' &&
        password.length <= 256 &&
        timingSafeEqual(
          Buffer.from(await passwordHash(password, share.password_hash.split('.')[0])),
          Buffer.from(share.password_hash),
        )
      ) {
        setCookie(c, 'share', await sign(secret, slug, 'open'), {
          path,
          httpOnly: true,
          secure: true,
          sameSite: 'Lax',
          maxAge: 86400,
        })
        return c.redirect(path, 303)
      }
    }
    return c.html(
      page(
        'Password',
        html`<form method="post">
          <input name="password" type="password" aria-label="Password" required maxlength="256" />
          ${c.req.method === 'POST' ? 'Incorrect password' : ''}<button>Open</button>
        </form>`,
      ),
      401,
    )
  }
  const guest = await verify(secret, 'guest:' + slug, getCookie(c, 'guest'))
  if (
    guest &&
    !(await c.env.DB.prepare('SELECT id FROM guests WHERE id=? AND share_id=? AND blocked_at IS NULL')
      .bind(guest, share.id)
      .first())
  )
    return c.text('Forbidden', 403)
  c.set('guest', guest)
  return next()
})

// Only static build artifacts are served here. The private application and its API remain behind Access.
shared.get('/:slug/assets/:file', async (c) => {
  const file = c.req.param('file')
  if (!/^[a-zA-Z0-9_.-]+\.(?:m?js|css|woff2|wasm)$/.test(file)) return c.notFound()
  const asset = await c.env.ASSETS.fetch(new URL('/assets/' + file, c.req.url).href)
  if (asset.headers.get('content-type')?.includes('text/html')) return c.notFound()
  return asset
})
shared.get('/:slug/viewer', async (c) => {
  const asset = await c.env.ASSETS.fetch(new URL('/shared-viewer.html', c.req.url).href)
  const response = new Response(asset.body, asset)
  response.headers.set(
    'Content-Security-Policy',
    "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; worker-src 'self'; frame-src 'self' blob:; img-src 'self' blob: data:; font-src 'self' blob:; connect-src 'self' blob:; frame-ancestors 'self'; base-uri 'none'; form-action 'none'",
  )
  return response
})
shared.get('/:slug/metadata', (c) => {
  const { slug, name, format } = c.get('share')
  return c.json({ id: slug, name, format, parent_id: null, area: 'library', kind: 'file', updated_at: 0 })
})

const inline: Record<string, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
}

shared.get('/:slug/content', async (c) => {
  const s = c.get('share')
  const type = Object.hasOwn(inline, s.format) ? inline[s.format] : undefined
  const attachment = c.req.query('download') === '1'
  if (!s.r2_key || (attachment && !s.allow_download)) return c.notFound()
  const obj = await c.env.FILES.get(s.r2_key)
  if (!obj) return c.notFound()
  c.header('Content-Type', attachment ? 'application/octet-stream' : (type ?? 'application/octet-stream'))
  c.header(
    'Content-Disposition',
    attachment ? "attachment; filename*=UTF-8''" + encodeURIComponent(s.name) : 'inline',
  )
  return c.body(obj.body)
})

shared.get('/:slug', async (c) => {
  const s = c.get('share')
  const guest = c.get('guest')
  const path = '/share/' + s.slug
  const src = path + '/content'
  const annotations = await c.env.DB.prepare(
    `SELECT a.id,a.kind,a.body,json_extract(a.anchor,'$.quote') quote,
    g.display_name guest,a.author_guest_id FROM annotations a LEFT JOIN guests g ON g.id=a.author_guest_id
    WHERE a.user_id=? AND a.item_id=? AND a.deleted_at IS NULL AND
    ((a.author_guest_id IS NULL AND ?=1) OR (g.share_id=? AND g.blocked_at IS NULL AND ?=1))
    ORDER BY a.created_at`,
  )
    .bind(s.user_id, s.target_id, s.show_annotations, s.id, s.allow_comments)
    .all<Annotation>()
  let document = html`<p>Preview unavailable</p>`
  if (s.r2_key && s.format === 'pdf') document = html`<iframe title="${s.name}" src="${src}"></iframe>`
  else if (s.r2_key && Object.hasOwn(inline, s.format)) document = html`<img alt="${s.name}" src="${src}" />`
  else if (s.r2_key && ['md', 'csv', 'txt', 'html'].includes(s.format)) {
    const file = await c.env.FILES.get(s.r2_key)
    if (file && file.size <= 4 * 1024 * 1024) document = html`<pre>${await file.text()}</pre>`
  } else {
    const { results } = await c.env.DB.prepare(
      'SELECT text FROM item_text WHERE item_id=? AND user_id=? ORDER BY rowid LIMIT 500',
    )
      .bind(s.target_id, s.user_id)
      .all<{ text: string }>()
    if (results.length) document = html`<pre>${results.map((r) => r.text).join('\n')}</pre>`
  }
  const enhance =
    s.r2_key &&
    ['pdf', 'epub', 'html', 'csv', 'docx', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'image'].includes(s.format)
  const nonce = crypto.randomUUID()
  c.header(
    'Content-Security-Policy',
    "default-src 'none'; frame-ancestors 'self'; base-uri 'none'; form-action 'self'; img-src 'self'; style-src 'unsafe-inline'; script-src 'nonce-" +
      nonce +
      "' https://challenges.cloudflare.com; frame-src 'self' https://challenges.cloudflare.com",
  )
  return c.html(
    page(
      s.name,
      html`<div id="fallback">${document}</div>
        ${
          enhance
            ? html`<script nonce="${nonce}">
                  window.addEventListener('message', (event) => {
                    const viewer = document.getElementById('viewer')
                    if (
                      event.origin === location.origin &&
                      event.source === viewer?.contentWindow &&
                      event.data === 'viewer-ready'
                    ) {
                      document.getElementById('fallback').remove()
                      viewer.hidden = false
                    }
                  })
                </script>
                <iframe hidden id="viewer" src="${path}/viewer" title="${s.name}"></iframe>`
            : ''
        }
        ${s.allow_download ? html`<a href="${src}?download=1">Download</a>` : ''}
        ${annotations.results.map(
          (a) =>
            html`<article>
              <strong>${a.guest ? 'Guest · ' + a.guest : a.kind}</strong>
              ${a.quote ? html`<q>${a.quote}</q>` : ''}${a.body || ''}
              ${
                guest && guest === a.author_guest_id
                  ? html`<form method="post" action="${path}/comments/${a.id}">
                      <textarea name="body" required maxlength="2000">${a.body}</textarea
                      ><button>Save</button> <button name="remove" value="1" formnovalidate>Delete</button>
                    </form>`
                  : ''
              }
            </article>`,
        )}
        ${
          s.allow_comments
            ? html`<form method="post" action="${path}/comments">
                ${
                  guest
                    ? ''
                    : html`<input name="name" placeholder="Name" aria-label="Name" required maxlength="60" />
                        <script
                          src="https://challenges.cloudflare.com/turnstile/v0/api.js"
                          async
                          defer
                        ></script>
                        <div class="cf-turnstile" data-sitekey="${c.env.TURNSTILE_SITE_KEY}"></div>`
                }
                <textarea name="body" aria-label="Comment" required maxlength="2000"></textarea
                ><button>Comment</button>
              </form>`
            : ''
        }`,
    ),
  )
})

shared.post('/:slug/comments/:id?', async (c) => {
  const s = c.get('share')
  if (!s.allow_comments || !c.env.SHARE_SECRET) return c.text('Forbidden', 403)
  const db = c.env.DB
  const ip = c.req.header('cf-connecting-ip') || 'local'
  if ((await limited(db, 'comment:' + s.slug + ':' + ip, 10)) || (await limited(db, 'all:' + s.slug, 100)))
    return c.text('Try again later', 429)
  const data = await c.req.parseBody()
  const body = typeof data.body === 'string' ? data.body.trim() : ''
  const id = c.req.param('id')
  const remove = id && data.remove === '1'
  if (!remove && (!body || body.length > 2000)) return c.text('Invalid comment', 400)
  const path = '/share/' + s.slug
  let guest = c.get('guest')
  const now = Date.now()
  if (id) {
    if (!guest) return c.text('Forbidden', 403)
    const { meta } = await db
      .prepare(
        `UPDATE annotations SET body=?,updated_at=?,deleted_at=? WHERE id=?
      AND author_guest_id=? AND user_id=? AND item_id=? AND kind='comment' AND deleted_at IS NULL`,
      )
      .bind(remove ? null : body, now, remove ? now : null, id, guest, s.user_id, s.target_id)
      .run()
    return meta.changes ? c.redirect(path, 303) : c.notFound()
  }
  if (!guest) {
    const name = typeof data.name === 'string' ? data.name.trim() : ''
    const token = data['cf-turnstile-response']
    if (!name || name.length > 60 || typeof token !== 'string' || !token || !c.env.TURNSTILE_SECRET)
      return c.text('Invalid guest', 400)
    const result = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: new URLSearchParams({ secret: c.env.TURNSTILE_SECRET, response: token, remoteip: ip }),
    })
    const check = await result.json<{ success: boolean; hostname: string }>()
    if (!check.success || check.hostname !== new URL(c.req.url).hostname)
      return c.text('Verification failed', 403)
    guest = uuidv7()
    await db
      .prepare('INSERT INTO guests(id,share_id,display_name,created_at) VALUES(?,?,?,?)')
      .bind(guest, s.id, name, now)
      .run()
    setCookie(c, 'guest', await sign(c.env.SHARE_SECRET, 'guest:' + s.slug, guest), {
      path,
      httpOnly: true,
      secure: true,
      sameSite: 'Lax',
      maxAge: 86400,
    })
  }
  await db
    .prepare(
      `INSERT INTO annotations(id,user_id,item_id,kind,anchor,body,author_guest_id,created_at,updated_at)
    VALUES(?,?,?,'comment',?,?,?,?,?)`,
    )
    .bind(uuidv7(), s.user_id, s.target_id, JSON.stringify({ kind: 'document' }), body, guest, now, now)
    .run()
  return c.redirect(path, 303)
})
