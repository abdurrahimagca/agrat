import { files } from './files'
import { citations } from './citations'
import { notes } from './notes'
import { annotations } from './annotations'
import { library } from './library'
import { Hono } from 'hono'
import { z } from 'zod'
import type { AppContext } from '../env'
import type { Item, Space } from '../rows'
import { json } from '../validate'
import { uuidv7 } from '../id'

const name = z.string().trim().min(1).max(200)

const newItem = z.object({
  space_id: z.string(),
  parent_id: z.string().nullable().default(null),
  area: z.enum(['inbox', 'library']),
  kind: z.enum(['folder', 'note']),
  name,
})

export const api = new Hono<AppContext>()
  .route('/', files)
  .route('/', notes)
  .route('/', citations)
  .route('/items/:itemId/annotations', annotations)
  .get('/me', async (c) => {
    const user = c.get('user')
    const { results: spaces } = await c.env.DB.prepare(
      'SELECT id, name, position FROM spaces WHERE user_id = ? ORDER BY position',
    )
      .bind(user.id)
      .all<Space>()
    return c.json({ user, spaces })
  })
  .post('/spaces', json(z.object({ name })), async (c) => {
    const { name } = c.req.valid('json')
    const user = c.get('user')
    const now = Date.now()
    const id = uuidv7(now)
    await c.env.DB.prepare(
      `INSERT INTO spaces (id, user_id, name, position, created_at)
       SELECT ?, ?, ?, COALESCE(MAX(position) + 1, 0), ? FROM spaces WHERE user_id = ?`,
    )
      .bind(id, user.id, name, now, user.id)
      .run()
    return c.json({ id }, 201)
  })
  .get('/spaces/:spaceId/items', async (c) => {
    const user = c.get('user')
    const { results } = await c.env.DB.prepare(
      `SELECT id, parent_id, area, kind, format, name, updated_at FROM items
        WHERE user_id = ? AND space_id = ? AND deleted_at IS NULL
          AND (expires_at IS NULL OR expires_at > ?)
        ORDER BY kind = 'folder' DESC, name COLLATE NOCASE`,
    )
      .bind(user.id, c.req.param('spaceId'), Date.now())
      .all<Item>()
    return c.json({ items: results })
  })
  .post('/items', json(newItem), async (c) => {
    const user = c.get('user')
    const b = c.req.valid('json')

    const space = await c.env.DB.prepare('SELECT id FROM spaces WHERE id = ? AND user_id = ?')
      .bind(b.space_id, user.id)
      .first()
    if (!space) return c.json({ error: 'not_found' }, 404)

    if (b.parent_id) {
      const parent = await c.env.DB.prepare(
        `SELECT id FROM items WHERE id = ? AND user_id = ? AND space_id = ? AND area = ?
            AND kind = 'folder' AND deleted_at IS NULL`,
      )
        .bind(b.parent_id, user.id, b.space_id, b.area)
        .first()
      if (!parent) return c.json({ error: 'invalid_parent' }, 400)
    }

    const now = Date.now()
    const id = uuidv7(now)
    await c.env.DB.prepare(
      `INSERT INTO items (id, user_id, space_id, parent_id, area, kind, format, name, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        user.id,
        b.space_id,
        b.parent_id,
        b.area,
        b.kind,
        b.kind === 'note' ? 'md' : null,
        b.name,
        now,
        now,
      )
      .run()
    return c.json({ id }, 201)
  })
  .route('/', library)
  .get('/items/:id/text', async (c) => {
    const item = await c.env.DB.prepare(
      `SELECT id FROM items WHERE id=? AND user_id=? AND deleted_at IS NULL
      AND (expires_at IS NULL OR expires_at>?)`,
    )
      .bind(c.req.param('id'), c.get('user').id, Date.now())
      .first()
    if (!item) return c.json({ error: 'not_found' }, 404)
    const { results } = await c.env.DB.prepare(
      'SELECT text FROM item_text WHERE item_id=? AND user_id=? ORDER BY rowid',
    )
      .bind(item.id, c.get('user').id)
      .all<{ text: string }>()
    return c.json({ text: results.map((r) => r.text).join('\n') })
  })
