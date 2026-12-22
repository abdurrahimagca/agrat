// Uploading a file: start it, PUT the file straight to R2, then complete it. The item only appears once it's complete.
import { and, eq, lt, sql } from 'drizzle-orm'
import { items, itemVersions, uploads, users, type Database } from '../db'
import type { Env } from '../env'
import { requireDestination } from '../items/service'
import { Failure } from '../lib/errors'
import { uuidv7 } from '../lib/id'
import type { Created } from '../lib/schemas'
import { formatOf } from './formats'
import { MAX_FILE_SIZE, type NewUpload, type StartedUpload } from './schemas'
import { signUploadUrl } from './signing'

type Upload = typeof uploads.$inferSelect

const DAY = 24 * 60 * 60 * 1000

/** Where a version's bytes are in R2. Every version has its own id, so saving a file never replaces an object. */
const r2Key = (upload: Upload) => `u/${upload.user_id}/${upload.id}/${upload.version_id}`

export async function startUpload(db: Database, env: Env, userId: string, file: NewUpload): Promise<StartedUpload> {
  if (file.size > MAX_FILE_SIZE) throw new Failure(413, 'too_large')
  await requireDestination(db, userId, file)
  await deleteAbandoned(db, env.FILES, userId)

  const now = Date.now()
  const upload = { ...file, id: uuidv7(now), version_id: uuidv7(now), user_id: userId, created_at: now }
  await db.insert(uploads).values(upload)
  return { id: upload.id, url: await signUploadUrl(env, r2Key(upload)) }
}

/** Checks that the whole file arrived, and turns the upload into an item with its first version. */
export async function completeUpload(
  db: Database,
  bucket: R2Bucket,
  userId: string,
  uploadId: string,
): Promise<Created> {
  const upload = await findUpload(db, userId, uploadId)
  const { id, version_id, space_id, parent_id, area, name, size } = upload
  const object = await bucket.head(r2Key(upload))
  if (object?.size !== size) throw new Failure(409, 'upload_incomplete')

  const now = Date.now()
  await db.batch([
    db.insert(items).values({
      id,
      user_id: userId,
      space_id,
      parent_id,
      area,
      kind: 'file',
      ...formatOf(name),
      name,
      current_version_id: version_id,
      created_at: now,
      updated_at: now,
    }),
    db.insert(itemVersions).values({ id: version_id, item_id: id, r2_key: r2Key(upload), size, created_at: now }),
    db
      .update(users)
      .set({ bytes_used: sql`${users.bytes_used} + ${size}` })
      .where(eq(users.id, userId)),
    db.delete(uploads).where(eq(uploads.id, id)),
  ])
  return { id }
}

/** Forgets an upload and deletes whatever arrived. */
export async function cancelUpload(db: Database, bucket: R2Bucket, userId: string, uploadId: string) {
  const upload = await findUpload(db, userId, uploadId)
  await bucket.delete(r2Key(upload))
  await db.delete(uploads).where(eq(uploads.id, upload.id))
}

/** Cancels the user's uploads that were never completed, such as when the browser was closed halfway. */
async function deleteAbandoned(db: Database, bucket: R2Bucket, userId: string) {
  const abandoned = and(eq(uploads.user_id, userId), lt(uploads.created_at, Date.now() - DAY))
  const rows = await db.select().from(uploads).where(abandoned)
  if (!rows.length) return
  await bucket.delete(rows.map(r2Key))
  await db.delete(uploads).where(abandoned)
}

/** Throws not_found unless the user started this upload. */
async function findUpload(db: Database, userId: string, uploadId: string): Promise<Upload> {
  const upload = await db
    .select()
    .from(uploads)
    .where(and(eq(uploads.id, uploadId), eq(uploads.user_id, userId)))
    .get()
  if (!upload) throw new Failure(404, 'not_found')
  return upload
}
