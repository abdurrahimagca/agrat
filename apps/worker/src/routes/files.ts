import { Hono, type Context } from 'hono'
import { z } from 'zod'
import type { AppContext } from '../env'
import { json, query, versioned } from '../validate'
import { uuidv7 } from '../id'

type C = Context<AppContext>
const chunk = 8 * 1024 * 1024
const maxParts = 128
const destination = z.object({
  space_id: z.string().min(1),
  area: z.enum(['inbox', 'library']),
  parent_id: z.string().min(1).optional(),
  name: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .regex(/^[^/\\\x00-\x1f]+$/),
})
const newUpload = destination.extend({ multipart: z.literal('1').optional() })
type Target = z.infer<typeof destination> & { mime: string; existing?: boolean }
const active = 'deleted_at IS NULL AND (expires_at IS NULL OR expires_at > ?)'
const key = (user: string, id: string, version: string) => 'u/' + user + '/' + id + '/' + version

async function valid(c: C, t: Target, id: string) {
  const owner = c.get('user').id
  const db = c.env.DB
  if (t.existing)
    return db
      .prepare("SELECT id FROM items WHERE id=? AND user_id=? AND kind='file' AND " + active)
      .bind(id, owner, Date.now())
      .first()
  if (t.parent_id)
    return db
      .prepare(
        "SELECT id FROM items WHERE id=? AND user_id=? AND space_id=? AND area=? AND kind='folder' AND " +
          active,
      )
      .bind(t.parent_id, owner, t.space_id, t.area, Date.now())
      .first()
  return db.prepare('SELECT id FROM spaces WHERE id=? AND user_id=?').bind(t.space_id, owner).first()
}

async function publish(c: C, t: Target, id: string, version: string, size: number, hash: ArrayBuffer) {
  const db = c.env.DB
  const owner = c.get('user').id
  const path = key(owner, id, version)
  const now = Date.now()
  const digest = Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('')
  const ext = t.name.match(/\.([a-z0-9]{1,16})$/i)?.[1]?.toLowerCase() ?? 'bin'
  const format = ext === 'markdown' ? 'md' : ext === 'htm' ? 'html' : ext
  try {
    await db.batch([
      t.existing
        ? db
            .prepare('UPDATE items SET current_version_id=?, mime=?, updated_at=? WHERE user_id=? AND id=?')
            .bind(version, t.mime, now, owner, id)
        : db
            .prepare(
              `INSERT INTO items(id,user_id,space_id,parent_id,area,kind,format,name,mime,current_version_id,created_at,updated_at)
             VALUES(?,?,?,?,?,'file',?,?,?,?,?,?)`,
            )
            .bind(
              id,
              owner,
              t.space_id,
              t.parent_id ?? null,
              t.area,
              format,
              t.name,
              t.mime,
              version,
              now,
              now,
            ),
      db
        .prepare('INSERT INTO item_versions(id,item_id,r2_key,size,sha256,created_at) VALUES(?,?,?,?,?,?)')
        .bind(version, id, path, size, digest, now),
      db.prepare('UPDATE users SET bytes_used=bytes_used+? WHERE id=?').bind(size, owner),
    ])
  } catch (err) {
    await c.env.FILES.delete(path)
    throw err
  }
  return c.json({ id, version_id: version }, 201)
}

async function start(c: C, fresh?: z.infer<typeof destination>) {
  const owner = c.get('user').id
  const id = c.req.param('id') ?? uuidv7()
  const version = uuidv7()
  const mime = (c.req.header('content-type') ?? 'application/octet-stream').split(';')[0].trim().toLowerCase()
  if (!/^[a-z0-9.+-]{1,64}\/[a-z0-9.+_-]{1,128}$/.test(mime)) return c.json({ error: 'invalid_type' }, 400)
  let target: Target
  if (!fresh) {
    const item = await c.env.DB.prepare(
      "SELECT name,space_id,area FROM items WHERE id=? AND user_id=? AND kind='file' AND " + active,
    )
      .bind(id, owner, Date.now())
      .first<Pick<Target, 'name' | 'area' | 'space_id'>>()
    if (!item) return c.json({ error: 'not_found' }, 404)
    target = { ...item, existing: true, mime }
  } else {
    const { space_id, area, parent_id, name } = fresh
    target = { space_id, area, parent_id, name, mime }
    if (!(await valid(c, target, id))) return c.json({ error: 'not_found' }, 404)
  }
  const path = key(owner, id, version)
  const options = { httpMetadata: { contentType: mime } }
  if (c.req.query('multipart') === '1') {
    const upload = await c.env.FILES.createMultipartUpload(path, options)
    try {
      await c.env.DB.prepare('INSERT INTO pending_uploads VALUES (?,?,?,?,?,?)')
        .bind(version, owner, id, upload.uploadId, JSON.stringify(target), Date.now() + 86400000)
        .run()
    } catch (err) {
      await upload.abort()
      throw err
    }
    return c.json({ upload: version }, 201)
  }
  const size = Number(c.req.header('content-length') ?? NaN)
  if (!Number.isSafeInteger(size) || size < 0 || size > chunk) return c.json({ error: 'use_multipart' }, 413)
  const bytes = await c.req.arrayBuffer()
  if (bytes.byteLength !== size) return c.json({ error: 'wrong_size' }, 400)
  const sha256 = await crypto.subtle.digest('SHA-256', bytes)
  await c.env.FILES.put(path, bytes, { ...options, sha256 })
  return publish(c, target, id, version, size, sha256)
}

const completed = z
  .array(z.object({ partNumber: z.number().int(), etag: z.string().max(256) }))
  .min(1)
  .max(maxParts)
  .refine((parts) => parts.every((p, i) => p.partNumber === i + 1))

type Session = { item_id: string; upload_id: string; destination: string }
async function session(c: C, consume = false) {
  const version = c.req.param('version')!
  const owner = c.get('user').id
  const condition = ' FROM pending_uploads WHERE version_id=? AND user_id=? AND expires_at>?'
  const sql = consume ? 'DELETE' + condition + ' RETURNING *' : 'SELECT *' + condition
  const row = await c.env.DB.prepare(sql).bind(version, owner, Date.now()).first<Session>()
  if (!row) return null
  const path = key(owner, row.item_id, version)
  const upload = c.env.FILES.resumeMultipartUpload(path, row.upload_id)
  return { upload, path, version, id: row.item_id, target: JSON.parse(row.destination) as Target }
}

export function byteRange(range: string, size: number) {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(range)
  if (!match || (!match[1] && !match[2])) return null
  const offset = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]))
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1
  return offset <= end ? { offset, length: end - offset + 1 } : null
}

function escapeChar(ch: string) {
  return '%' + ch.charCodeAt(0).toString(16)
}

export const files = new Hono<AppContext>()
  .post('/uploads', query(newUpload, 'invalid_destination'), (c) => start(c, c.req.valid('query')))
  .post('/items/:id/versions', (c) => start(c))
  .put('/uploads/:version/:part', async (c) => {
    const part = Number(c.req.param('part'))
    const size = Number(c.req.header('content-length'))
    if (!Number.isInteger(part) || part < 1 || part > maxParts || !size || size > chunk || !c.req.raw.body)
      return c.json({ error: 'invalid_part' }, 400)
    const s = await session(c)
    if (!s) return c.json({ error: 'not_found' }, 404)
    const { partNumber, etag }: { partNumber: number; etag: string } = await s.upload.uploadPart(part, c.req.raw.body)
    return c.json({ partNumber, etag })
  })
  .delete('/uploads/:version', async (c) => {
    const s = await session(c, true)
    if (!s) return c.json({ error: 'not_found' }, 404)
    await s.upload.abort()
    return c.body(null, 204)
  })
  .post('/uploads/:version/complete', json(completed, 'invalid_parts'), async (c) => {
    const parts = c.req.valid('json')
    const s = await session(c, true)
    if (!s) return c.json({ error: 'not_found' }, 404)
    if (!(await valid(c, s.target, s.id))) {
      await s.upload.abort()
      return c.json({ error: 'not_found' }, 404)
    }
    try {
      await s.upload.complete(parts)
    } catch (err) {
      await s.upload.abort()
      throw err
    }
    // R2 multipart ETags are not whole-file digests. Hash the stream without buffering it.
    let hash: ArrayBuffer
    let size: number
    try {
      const object = await c.env.FILES.get(s.path)
      if (!object) throw new Error('missing upload')
      size = object.size
      const digest = new crypto.DigestStream('SHA-256')
      await object.body.pipeTo(digest)
      hash = await digest.digest
    } catch (err) {
      await c.env.FILES.delete(s.path)
      throw err
    }
    return publish(c, s.target, s.id, s.version, size, hash)
  })
  .get('/items/:id/content', query(versioned), async (c) => {
    const file = await c.env.DB.prepare(
      `SELECT i.name,i.mime,v.sha256,v.size,v.r2_key FROM items i
      JOIN item_versions v ON v.item_id=i.id AND v.id=COALESCE(?,i.current_version_id)
      WHERE i.id=? AND i.user_id=? AND ` + active,
    )
      .bind(c.req.query('version') ?? null, c.req.param('id'), c.get('user').id, Date.now())
      .first<{ name: string; mime: string | null; sha256: string; size: number; r2_key: string }>()
    if (!file) return c.json({ error: 'not_found' }, 404)
    const etag = '"' + file.sha256 + '"'
    const headers = new Headers({
      'accept-ranges': 'bytes',
      etag,
      'cache-control': 'private, no-cache, no-transform',
      'content-security-policy': "sandbox; default-src 'none'",
      'x-content-type-options': 'nosniff',
      'content-disposition':
        "attachment; filename*=UTF-8''" + encodeURIComponent(file.name).replace(/['()*]/g, escapeChar),
      'content-type': file.mime ?? 'application/octet-stream',
    })
    if (
      c.req
        .header('if-none-match')
        ?.split(',')
        .some((v) => ['*', etag].includes(v.trim().replace(/^W\//, '')))
    )
      return new Response(null, { status: 304, headers })
    const request = c.req.header('range')
    let range: ReturnType<typeof byteRange> = null
    if (request && (c.req.header('if-range') ?? etag) === etag) {
      range = byteRange(request, file.size)
      if (!range) {
        headers.set('content-range', 'bytes */' + file.size)
        return new Response(null, { status: 416, headers })
      }
      headers.set('content-range', `bytes ${range.offset}-${range.offset + range.length - 1}/${file.size}`)
    }
    headers.set('content-length', String(range?.length ?? file.size))
    const object = await c.env.FILES.get(file.r2_key, range ? { range } : undefined)
    if (!object || !('body' in object)) return c.json({ error: 'not_found' }, 404)
    return new Response(object.body, { status: range ? 206 : 200, headers })
  })
