import { eq, sql } from 'drizzle-orm'
import { items, itemVersions, users, type Database } from '../db'
import { requireDestination } from '../items/service'
import { uuidv7 } from '../lib/id'
import type { Created } from '../lib/schemas'
import { formatOf } from './formats'
import type { NewFile } from './schemas'

/** Stores a file in R2 and creates its item. The bytes are streamed, so a large file never has to fit in memory. */
export async function uploadFile(
  db: Database,
  bucket: R2Bucket,
  userId: string,
  file: NewFile,
  bytes: ReadableStream | null,
): Promise<Created> {
  await requireDestination(db, userId, file)

  const now = Date.now()
  const id = uuidv7(now)
  const versionId = uuidv7(now)
  const type = formatOf(file.name)
  const key = `u/${userId}/${id}/${versionId}` // Every version has its own key, so objects are never overwritten.
  const { size } = await bucket.put(key, bytes, { httpMetadata: { contentType: type.mime } })

  await db.batch([
    db.insert(items).values({
      ...file,
      ...type,
      id,
      user_id: userId,
      kind: 'file',
      current_version_id: versionId,
      created_at: now,
      updated_at: now,
    }),
    db.insert(itemVersions).values({ id: versionId, item_id: id, r2_key: key, size, created_at: now }),
    db
      .update(users)
      .set({ bytes_used: sql`${users.bytes_used} + ${size}` })
      .where(eq(users.id, userId)),
  ])
  return { id }
}
