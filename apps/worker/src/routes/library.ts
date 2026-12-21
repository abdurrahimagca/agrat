import { Hono } from 'hono'
import { z } from 'zod'
import type { AppContext } from '../env'
import type { CollectionRow, PendingFile, SearchHit } from '../rows'
import { json } from '../validate'
import { uuidv7 } from '../id'

const name = z.string().trim().min(1).max(200)
const alive = 'i.deleted_at IS NULL AND (i.expires_at IS NULL OR i.expires_at > ?)'
const index = z
  .object({
    version: z.string().min(1),
    sections: z.array(z.object({ locator: z.string().max(500), text: z.string().max(120000) })).max(1000),
  })
  .refine((v) => v.sections.reduce((n, s) => n + s.text.length, 0) <= 1500000)

const own = "id=? AND user_id=? AND kind='shelf'"

export const library = new Hono<AppContext>()
  .get('/spaces/:space/collections', async (c) => {
    const { results } = await c.env.DB.prepare(
      `SELECT c.id,c.name,i.id AS item_id,i.name AS item_name,i.space_id
      FROM collections c LEFT JOIN collection_items m ON c.id=m.collection_id
      LEFT JOIN items i ON m.item_id=i.id AND i.user_id=c.user_id AND ${alive}
      WHERE c.space_id=? AND c.user_id=? AND c.kind='shelf' ORDER BY c.name,m.position`,
    )
      .bind(Date.now(), c.req.param('space'), c.get('user').id)
      .all<CollectionRow>()
    return c.json({ results })
  })
  .post('/spaces/:space/collections', json(z.object({ name }), 'invalid_name'), async (c) => {
    const input = c.req.valid('json')
    const id = uuidv7()
    const result = await c.env.DB.prepare(
      `INSERT INTO collections(id,user_id,space_id,kind,name,created_at)
      SELECT ?,user_id,id,'shelf',?,? FROM spaces WHERE id=? AND user_id=?`,
    )
      .bind(id, input.name, Date.now(), c.req.param('space'), c.get('user').id)
      .run()
    return result.meta.changes ? c.json({ id }, 201) : c.json({ error: 'not_found' }, 404)
  })
  .patch('/collections/:id', json(z.object({ name }), 'invalid_name'), async (c) => {
    const input = c.req.valid('json')
    const result = await c.env.DB.prepare('UPDATE collections SET name=? WHERE ' + own)
      .bind(input.name, c.req.param('id'), c.get('user').id)
      .run()
    return result.meta.changes ? c.json({ ok: true }) : c.json({ error: 'not_found' }, 404)
  })
  .delete('/collections/:id', async (c) => {
    const db = c.env.DB
    const args = [c.req.param('id'), c.get('user').id]
    await db.batch([
      db
        .prepare(
          'DELETE FROM collection_items WHERE collection_id IN (SELECT id FROM collections WHERE ' +
            own +
            ')',
        )
        .bind(...args),
      db.prepare('DELETE FROM collections WHERE ' + own).bind(...args),
    ])
    return c.json({ ok: true })
  })
  .put('/collections/:id/items/:item', async (c) => {
    const result = await c.env.DB.prepare(
      `INSERT OR IGNORE INTO collection_items(collection_id,item_id,position)
      SELECT c.id,i.id,? FROM collections c JOIN items i ON c.user_id=i.user_id
      WHERE c.id=? AND c.user_id=? AND c.kind='shelf' AND i.id=? AND ${alive}`,
    )
      .bind(Date.now(), c.req.param('id'), c.get('user').id, c.req.param('item'), Date.now())
      .run()
    return c.json({ added: result.meta.changes > 0 })
  })
  .delete('/collections/:id/items/:item', async (c) => {
    await c.env.DB.prepare(
      'DELETE FROM collection_items WHERE item_id=? AND collection_id IN (SELECT id FROM collections WHERE ' +
        own +
        ')',
    )
      .bind(c.req.param('item'), c.req.param('id'), c.get('user').id)
      .run()
    return c.json({ ok: true })
  })
  .post('/spaces/:space/capture', json(z.object({ text: name }), 'invalid_capture'), async (c) => {
    const input = c.req.valid('json')
    const db = c.env.DB
    const user = c.get('user').id
    const space = c.req.param('space')
    if (!(await db.prepare('SELECT id FROM spaces WHERE id=? AND user_id=?').bind(space, user).first()))
      return c.json({ error: 'not_found' }, 404)
    const now = Date.now()
    const id = uuidv7()
    const version = uuidv7()
    const bytes = new TextEncoder().encode(input.text)
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (b) =>
      b.toString(16).padStart(2, '0'),
    ).join('')
    const key = user + '/' + id + '/' + version
    await c.env.FILES.put(key, bytes, { httpMetadata: { contentType: 'text/markdown' } })
    try {
      await db.batch([
        db
          .prepare(
            `INSERT INTO items(id,user_id,space_id,area,kind,format,name,mime,current_version_id,created_at,updated_at,expires_at)
          VALUES(?,?,?,'inbox','note','md',?,'text/markdown',?,?,?,?)`,
          )
          .bind(
            id,
            user,
            space,
            input.text.split('\n')[0].slice(0, 64),
            version,
            now,
            now,
            now + 30 * 86400000,
          ),
        db
          .prepare('INSERT INTO item_versions(id,item_id,r2_key,size,sha256,created_at) VALUES(?,?,?,?,?,?)')
          .bind(version, id, key, bytes.length, hash, now),
        db
          .prepare('INSERT INTO item_text(item_id,user_id,locator,text) VALUES(?,?,?,?)')
          .bind(id, user, 'md', input.text),
        db.prepare('UPDATE users SET bytes_used=bytes_used+? WHERE id=?').bind(bytes.length, user),
      ])
    } catch (error) {
      await c.env.FILES.delete(key)
      throw error
    }
    return c.json({ id }, 201)
  })
  .post(
    '/items/:id/inbox',
    json(z.object({ action: z.enum(['keep', 'clear']) }), 'invalid_action'),
    async (c) => {
      const input = c.req.valid('json')
      const now = Date.now()
      const sql =
        input.action === 'keep' ? "area='library',parent_id=NULL,expires_at=NULL" : 'deleted_at=' + now
      const result = await c.env.DB.prepare(
        `UPDATE items SET ${sql},updated_at=? WHERE id=? AND user_id=? AND area='inbox'
      AND kind!='folder' AND deleted_at IS NULL AND (expires_at IS NULL OR expires_at>?)`,
      )
        .bind(now, c.req.param('id'), c.get('user').id, now)
        .run()
      return result.meta.changes ? c.json({ ok: true }) : c.json({ error: 'not_found' }, 404)
    },
  )
  .get('/search', async (c) => {
    const q = c.req.query('q')?.trim().slice(0, 160)
    if (!q) return c.json({ results: [] })
    const user = c.get('user').id
    const now = Date.now()
    const { results } = await c.env.DB.prepare(
      `
      SELECT i.id,i.name,i.space_id,NULL AS locator,i.name AS snippet FROM items i
        WHERE i.user_id=? AND ${alive} AND instr(lower(i.name),lower(?))
      UNION ALL
      SELECT i.id,i.name,i.space_id,t.locator,snippet(item_text,3,'','','…',18)
        FROM item_text t JOIN items i ON t.item_id=i.id AND i.user_id=t.user_id
        WHERE i.user_id=? AND ${alive} AND item_text MATCH ?
      UNION ALL
      SELECT i.id,i.name,i.space_id,a.anchor,substr(a.body,max(1,instr(lower(a.body),lower(?))-40),160)
        FROM annotations a JOIN items i ON a.item_id=i.id AND a.user_id=i.user_id
        WHERE i.user_id=? AND ${alive} AND a.kind='comment' AND a.deleted_at IS NULL AND instr(lower(a.body),lower(?))
      LIMIT 80`,
    )
      .bind(user, now, q, user, now, '"' + q.replaceAll('"', '""') + '"*', q, user, now, q)
      .all<SearchHit>()
    return c.json({ results })
  })
  .get('/search/pending', async (c) => {
    const { results } = await c.env.DB.prepare(
      `SELECT i.id,i.format,i.name,i.current_version_id AS version
      FROM items i JOIN item_versions v ON i.current_version_id=v.id AND v.item_id=i.id
      WHERE i.user_id=? AND ${alive} AND i.indexed_version_id IS NOT i.current_version_id
      AND i.kind='file' AND v.size<=33554432 ORDER BY i.updated_at DESC LIMIT 50`,
    )
      .bind(c.get('user').id, Date.now())
      .all<PendingFile>()
    return c.json({ results })
  })
  // Extraction runs in the authenticated web client. Only accept the version it read.
  .put('/search/:item', json(index, 'invalid_index'), async (c) => {
    const input = c.req.valid('json')
    const db = c.env.DB
    const args = [c.req.param('item'), c.get('user').id, input.version]
    const condition = 'id=? AND user_id=? AND current_version_id=? AND deleted_at IS NULL'
    const result = await db.batch([
      db
        .prepare('DELETE FROM item_text WHERE item_id IN (SELECT id FROM items WHERE ' + condition + ')')
        .bind(...args),
      db
        .prepare(
          `INSERT INTO item_text(item_id,user_id,locator,text)
        SELECT i.id,i.user_id,json_extract(j.value,'$.locator'),json_extract(j.value,'$.text')
        FROM (SELECT * FROM items WHERE ${condition}) i, json_each(?) j`,
        )
        .bind(...args, JSON.stringify(input.sections)),
      db.prepare('UPDATE items SET indexed_version_id=current_version_id WHERE ' + condition).bind(...args),
    ])
    return result[2].meta.changes ? c.json({ ok: true }) : c.json({ error: 'stale_version' }, 409)
  })
