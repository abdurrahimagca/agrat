import { Hono } from 'hono'
import type { AppContext } from '../env'
import type { Backlink, CitedItem } from '../rows'
import { references } from '../../../citations'
import { uuidv7 } from '../id'

const active = 'user_id = ? AND deleted_at IS NULL AND (expires_at IS NULL OR expires_at > ?)'

// Run in the same batch as the version update. A lost write race must not alter backlinks.
export function replaceLinks(db: D1Database, id: string, user: string, version: string, text: string) {
  const guard = 'EXISTS (SELECT 1 FROM items WHERE id = ? AND current_version_id = ?)'
  const rows = references(text).map((link) => ({ ...link, key: uuidv7() }))
  const now = Date.now()
  return [
    db
      .prepare(`DELETE FROM links WHERE from_item_id = ? AND user_id = ? AND ${guard}`)
      .bind(id, user, id, version),
    db
      .prepare(
        `INSERT INTO links (id, user_id, from_item_id, from_anchor, to_item_id, to_anchor, created_at)
      SELECT json_extract(j.value, '$.key'), ?, ?, json_object('line', json_extract(j.value, '$.line')),
        i.id, json_object('version', json_extract(j.value, '$.version'), 'anchor', j.value -> '$.anchor'), ?
      FROM json_each(?) j JOIN items i ON i.id = json_extract(j.value, '$.id')
      WHERE ${active} AND ${guard}`,
      )
      .bind(user, id, now, JSON.stringify(rows), user, now, id, version),
  ]
}

export const citations = new Hono<AppContext>().get('/items/:id/citations', async (c) => {
  const id = c.req.param('id')
  const user = c.get('user').id
  const now = Date.now()
  const item = await c.env.DB.prepare(
    `SELECT id, space_id, parent_id, name, format, kind, area, updated_at, current_version_id
         FROM items WHERE id = ? AND ${active}`,
  )
    .bind(id, user, now)
    .first<CitedItem>()
  if (!item) return c.json({ error: 'not_found' }, 404)
  const { results } = await c.env.DB.prepare(
    `SELECT i.id, i.name, json_extract(l.from_anchor, '$.line') AS line
         FROM links l JOIN (SELECT id, name FROM items WHERE ${active}) i ON i.id = l.from_item_id
         WHERE l.to_item_id = ? AND l.user_id = ? ORDER BY i.name, line`,
  )
    .bind(user, now, id, user)
    .all<Backlink>()
  return c.json({ item, backlinks: results })
})
