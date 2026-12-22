// Serving a file's bytes, whole or in part, so a viewer can open a large file without downloading all of it.
import { and, eq, ne } from 'drizzle-orm'
import { isLive, items, itemVersions, type Database } from '../db'
import { Failure } from '../lib/errors'
import { formatOf } from './formats'
import { parseRange } from './range'

export type Version = typeof itemVersions.$inferSelect

/** A file or a note, with its current version. A note has none until something is written in it. */
export type StoredFile = { name: string; format: string | null; created_at: number; version: Version | null }

/** Throws not_found unless it's the user's own live file or note. */
export async function findFile(db: Database, userId: string, itemId: string): Promise<StoredFile> {
  const file = await db
    .select({
      name: items.name,
      kind: items.kind,
      format: items.format,
      created_at: items.created_at,
      version: itemVersions,
    })
    .from(items)
    .leftJoin(itemVersions, eq(itemVersions.id, items.current_version_id))
    .where(and(eq(items.id, itemId), eq(items.user_id, userId), ne(items.kind, 'folder'), isLive()))
    .get()
  if (!file) throw new Failure(404, 'not_found')
  return file.kind === 'note' ? { ...file, name: `${file.name}.md` } : file // Notes are named without an extension.
}

type Conditions = { range?: string; ifRange?: string; ifNoneMatch?: string }

/**
 * Answers 200 with the whole file, 206 with the requested range, or 304 if the browser already has this version.
 * A note nothing was written in yet is a 204.
 */
export async function serveFile(bucket: R2Bucket, file: StoredFile, conditions: Conditions): Promise<Response> {
  if (!file.version) return new Response(null, { status: 204 })
  const { id, r2_key, size } = file.version
  const etag = `"${id}"`
  const headers = new Headers({
    etag,
    'accept-ranges': 'bytes',
    'cache-control': 'private, no-cache', // The browser keeps a copy but asks every time if it's still current.
    'content-type': formatOf(file.name).mime,
    'content-disposition': `attachment; filename*=UTF-8''${encodeFilename(file.name)}`,
    // Uploaded files can hold anything. These keep one that's opened directly from acting as part of the app.
    'content-security-policy': "sandbox; default-src 'none'",
    'x-content-type-options': 'nosniff',
  })
  if (conditions.ifNoneMatch?.includes(etag)) return new Response(null, { status: 304, headers })

  // If-Range asks for the range only if the file hasn't changed since the browser got the rest of it.
  const unchanged = !conditions.ifRange || conditions.ifRange === etag
  const range = unchanged ? parseRange(conditions.range, size) : null
  if (range === 'invalid') throw new Failure(416, 'invalid_range')

  const object = await bucket.get(r2_key, range ? { range } : {})
  if (!object) throw new Error(`missing from R2: ${r2_key}`)

  headers.set('content-length', String(range ? range.length : size))
  if (!range) return new Response(object.body, { headers })
  headers.set('content-range', `bytes ${range.offset}-${range.offset + range.length - 1}/${size}`)
  return new Response(object.body, { status: 206, headers })
}

/**
 * Serves an HTML file as a page that runs, scripts included. The sandbox gives it an origin of its own, so it can't
 * read the user's cookies, storage or API, even when it's opened in its own tab.
 */
export async function servePage(bucket: R2Bucket, file: StoredFile, conditions: Conditions): Promise<Response> {
  if (file.format !== 'html') throw new Failure(404, 'not_found')
  const page = await serveFile(bucket, file, { ifNoneMatch: conditions.ifNoneMatch })
  page.headers.delete('content-disposition')
  page.headers.set(
    'content-security-policy',
    'sandbox allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-downloads allow-pointer-lock',
  )
  return page
}

/** encodeURIComponent leaves a few characters alone that aren't allowed in this header. */
const encodeFilename = (name: string) =>
  encodeURIComponent(name).replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16)}`)
