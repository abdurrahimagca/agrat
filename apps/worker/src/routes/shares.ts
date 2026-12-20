import { Hono } from 'hono'
import { z } from 'zod'
import type { AppContext } from '../env'
import { uuidv7 } from '../id'
import { passwordHash, slug } from '../auth/share'

export const shares = new Hono<AppContext>()
shares.use('*', async (c, next) => {
  c.header('Cache-Control', 'private, no-store')
  return next()
})
shares.get('/', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT s.id,s.slug,s.mode,s.expires_at,i.name FROM shares s
    JOIN items i ON i.id=s.target_id AND i.user_id=s.user_id
    WHERE s.user_id=? AND s.revoked_at IS NULL AND s.target_kind='item' AND i.deleted_at IS NULL
    ORDER BY s.created_at DESC`,
  )
    .bind(c.get('user').id)
    .all()
  return c.json({ shares: results })
})
shares.post('/', async (c) => {
  if (!c.req.header('content-type')?.startsWith('application/json'))
    return c.json({ error: 'expected_json' }, 415)
  const input = z
    .object({
      item: z.string(),
      password: z.string().max(256).default(''),
      comments: z.boolean(),
      annotations: z.boolean(),
      download: z.boolean(),
      expires: z.number().int().positive().nullable(),
    })
    .safeParse(await c.req.json().catch(() => null))
  if (!input.success) return c.json({ error: 'invalid_body' }, 400)
  const { item, password, comments, annotations, download, expires } = input.data
  if (expires && expires <= Date.now()) return c.json({ error: 'invalid_expiry' }, 400)
  if ((password || comments) && !c.env.SHARE_SECRET) return c.json({ error: 'missing_share_secret' }, 503)
  if (comments && (!c.env.TURNSTILE_SITE_KEY || !c.env.TURNSTILE_SECRET))
    return c.json({ error: 'missing_turnstile' }, 503)
  const link = slug()
  const { meta } = await c.env.DB.prepare(
    `INSERT INTO shares
    (id,user_id,slug,target_kind,target_id,mode,password_hash,show_annotations,allow_download,allow_comments,expires_at,created_at)
    SELECT ?,user_id,?,'item',id,?,?,?,?,?,?,? FROM items WHERE id=? AND user_id=? AND kind!='folder'
    AND deleted_at IS NULL AND (expires_at IS NULL OR expires_at>?)`,
  )
    .bind(
      uuidv7(),
      link,
      password ? 'password' : 'public',
      password ? await passwordHash(password) : null,
      +annotations,
      +download,
      +comments,
      expires,
      Date.now(),
      item,
      c.get('user').id,
      Date.now(),
    )
    .run()
  return meta.changes ? c.json({ slug: link }, 201) : c.json({ error: 'not_found' }, 404)
})
shares.delete('/:id', async (c) => {
  const { meta } = await c.env.DB.prepare(
    'UPDATE shares SET revoked_at=? WHERE id=? AND user_id=? AND revoked_at IS NULL',
  )
    .bind(Date.now(), c.req.param('id'), c.get('user').id)
    .run()
  return meta.changes ? c.json({ ok: true }) : c.json({ error: 'not_found' }, 404)
})
