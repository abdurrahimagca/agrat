// Saving text from the editor. It saves about once a second while the user types, so not every save is kept.
import { and, eq, sql } from 'drizzle-orm'
import { items, itemVersions, users, type Database } from '../db'
import { Failure } from '../lib/errors'
import { uuidv7 } from '../lib/id'
import { findFile, type StoredFile, type Version } from './content'
import { formatOf } from './formats'

const EDITABLE = ['md', 'txt']
export const MAX_TEXT_SIZE = 5 * 1024 * 1024

/** How long saves go into the same version before a new one starts. */
const VERSION_SPAN = 10 * 60 * 1000

/**
 * Saves a note or a text file and returns the id of its new version. `editing` is the version the user started from,
 * or null if the note was still empty. If someone saved another one since, this throws instead of overwriting it.
 */
export async function saveText(
  db: Database,
  bucket: R2Bucket,
  userId: string,
  itemId: string,
  editing: string | null,
  text: ArrayBuffer,
): Promise<string> {
  const file = await findFile(db, userId, itemId)
  if (!EDITABLE.includes(file.format ?? '')) throw new Failure(400, 'not_editable')
  if ((file.version?.id ?? null) !== editing) throw new Failure(412, 'changed_elsewhere')

  const now = Date.now()
  const id = uuidv7(now)
  const key = `u/${userId}/${itemId}/${id}`
  const size = text.byteLength
  const replaced = replaceable(file, now)
  await bucket.put(key, text, { httpMetadata: { contentType: formatOf(file.name).mime } })

  const [, updated] = await db.batch([
    db.insert(itemVersions).values({ id, item_id: itemId, r2_key: key, size, created_at: replaced?.created_at ?? now }),
    db
      .update(items)
      .set({ current_version_id: id, updated_at: now })
      .where(and(eq(items.id, itemId), sql`${items.current_version_id} IS ${editing}`)) // Two saves can get this far at once.
      .returning({ id: items.id }),
  ])
  if (!updated.length) {
    await deleteVersion(db, bucket, { id, r2_key: key })
    throw new Failure(412, 'changed_elsewhere')
  }

  await db
    .update(users)
    .set({ bytes_used: sql`${users.bytes_used} + ${size - (replaced?.size ?? 0)}` })
    .where(eq(users.id, userId))
  if (replaced) await deleteVersion(db, bucket, replaced)
  return id
}

/** The version this save takes the place of: the last one, if it's recent and isn't the file as it was uploaded. */
function replaceable({ version, created_at }: StoredFile, now: number): Version | null {
  if (!version || version.created_at === created_at) return null
  return now - version.created_at < VERSION_SPAN ? version : null
}

async function deleteVersion(db: Database, bucket: R2Bucket, version: Pick<Version, 'id' | 'r2_key'>) {
  await db.delete(itemVersions).where(eq(itemVersions.id, version.id))
  await bucket.delete(version.r2_key)
}
