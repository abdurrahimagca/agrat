import { replaceLinks } from './citations'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { z } from 'zod'
import type { AppContext } from '../env'
import { uuidv7 } from '../id'
import { json, query, versioned } from '../validate'

const owned = `user_id = ? AND kind = 'note' AND deleted_at IS NULL
  AND (expires_at IS NULL OR expires_at > ?)`

const draft = z.object({ text: z.string(), version_id: z.string().nullable() })

export const notes = new Hono<AppContext>()
  .get('/items/:id/note', query(versioned), async (c) => {
    const version = c.req.query('version')
    const note = await c.env.DB.prepare(
      `SELECT i.current_version_id, v.id AS version_id, v.r2_key FROM
       (SELECT * FROM items WHERE id = ? AND ${owned}) i
       LEFT JOIN item_versions v ON v.item_id = i.id AND v.id = COALESCE(?, i.current_version_id)`,
    )
      .bind(c.req.param('id'), c.get('user').id, Date.now(), version ?? null)
      .first<{ current_version_id: string | null; version_id: string | null; r2_key: string | null }>()
    if (!note || (!note.r2_key && (version !== undefined || note.current_version_id))) {
      return c.json({ error: 'not_found' }, 404)
    }
    if (!note.r2_key) return c.json({ text: '', version_id: null })
    const object = await c.env.FILES.get(note.r2_key)
    if (!object) return c.json({ error: 'missing_version' }, 503)
    return c.json({ text: await object.text(), version_id: note.version_id })
  })
  .put('/items/:id/note', bodyLimit({ maxSize: 1024 * 1024 }), json(draft), async (c) => {
    const { text, version_id: previous } = c.req.valid('json')
    const bytes = new TextEncoder().encode(text)
    // Keep indexed text within D1's bound parameter limits.
    if (bytes.length > 96 * 1024) return c.json({ error: 'note_too_large' }, 413)
    const { DB, FILES } = c.env
    const id = c.req.param('id')
    const user = c.get('user').id
    const now = Date.now()
    const note = await DB.prepare(`SELECT current_version_id FROM items WHERE id = ? AND ${owned}`)
      .bind(id, user, now)
      .first<{ current_version_id: string | null }>()
    if (!note) return c.json({ error: 'not_found' }, 404)
    if (note.current_version_id !== previous) return c.json({ error: 'conflict' }, 409)

    const version = uuidv7(now)
    const key = `notes/${user}/${id}/${version}.md`
    const digest = await crypto.subtle.digest('SHA-256', bytes)
    const hash = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
    await FILES.put(key, bytes, { httpMetadata: { contentType: 'text/markdown; charset=utf-8' } })

    // Compare-and-swap and every dependent write run in the same D1 transaction.
    const guard = 'EXISTS (SELECT 1 FROM items WHERE id = ? AND current_version_id = ?)'
    const [update] = await DB.batch([
      DB.prepare(
        `UPDATE items SET current_version_id = ?, updated_at = ?, mime = 'text/markdown'
      WHERE id = ? AND ${owned} AND current_version_id IS ?`,
      ).bind(version, now, id, user, Date.now(), previous),
      DB.prepare(
        `INSERT INTO item_versions (id,item_id,r2_key,size,sha256,created_at)
      SELECT ?,?,?,?,?,? WHERE ${guard}`,
      ).bind(version, id, key, bytes.length, hash, now, id, version),
      DB.prepare(`UPDATE users SET bytes_used = bytes_used + ? WHERE id = ? AND ${guard}`).bind(
        bytes.length,
        user,
        id,
        version,
      ),
      DB.prepare(`DELETE FROM item_text WHERE item_id = ? AND user_id = ? AND ${guard}`).bind(
        id,
        user,
        id,
        version,
      ),
      DB.prepare(
        `INSERT INTO item_text (item_id,user_id,locator,text)
      SELECT ?,?,'{}',? WHERE ${guard}`,
      ).bind(id, user, text, id, version),
      ...replaceLinks(DB, id, user, version, text),
    ])
    if (!update.meta.changes) {
      await FILES.delete(key)
      return c.json({ error: 'conflict' }, 409)
    }
    return c.json({ version_id: version })
  })
