import { Hono } from 'hono'
import { z } from 'zod'
import type { AppContext } from '../env'
import type { Token } from '../rows'
import { json } from '../validate'
import { digest } from '../auth/tokens'
import { uuidv7 } from '../id'

export const tokens = new Hono<AppContext>()
  .use('*', async (c, next) => {
    if (c.get('tokenAuth')) return c.json({ error: 'interactive_login_required' }, 403)
    if (c.req.method !== 'GET' && !c.req.header('content-type')?.startsWith('application/json'))
      return c.json({ error: 'expected_json' }, 415)
    c.header('Cache-Control', 'no-store')
    return next()
  })
  .get('/', async (c) => {
    const { results } = await c.env.DB.prepare(
      `SELECT id,name,created_at,last_used_at,expires_at
      FROM api_tokens WHERE user_id=? AND revoked_at IS NULL ORDER BY created_at DESC`,
    )
      .bind(c.get('user').id)
      .all<Token>()
    return c.json({ tokens: results })
  })
  .post('/', json(z.object({ name: z.string().trim().min(1).max(100) }), 'invalid_name'), async (c) => {
    const input = c.req.valid('json')
    const token =
      'agrat_' +
      Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('')
    const id = uuidv7()
    await c.env.DB.prepare(
      `INSERT INTO api_tokens(id,user_id,name,token_hash,scopes,created_at)
      VALUES(?,?,?,?,'library',?)`,
    )
      .bind(id, c.get('user').id, input.name, await digest(token), Date.now())
      .run()
    return c.json({ id, token }, 201)
  })
  .delete('/:id', async (c) => {
    const { meta } = await c.env.DB.prepare(
      'UPDATE api_tokens SET revoked_at=? WHERE id=? AND user_id=? AND revoked_at IS NULL',
    )
      .bind(Date.now(), c.req.param('id'), c.get('user').id)
      .run()
    return meta.changes ? c.json({ ok: true }) : c.json({ error: 'not_found' }, 404)
  })
