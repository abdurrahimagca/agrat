// Uploading a file: start it, send its parts, then complete it. The item only appears once it's complete.
import { and, eq, lt, sql } from 'drizzle-orm'
import { items, itemVersions, uploads, users, type Database } from '../db'
import { requireDestination } from '../items/service'
import { Failure } from '../lib/errors'
import { uuidv7 } from '../lib/id'
import type { Created } from '../lib/schemas'
import { formatOf } from './formats'
import { MAX_FILE_SIZE, PART_SIZE, type NewUpload, type StartedUpload, type UploadedPart } from './schemas'

type Upload = typeof uploads.$inferSelect

const WEEK = 7 * 24 * 60 * 60 * 1000

/** Where a version's bytes are in R2. Objects are never overwritten, because every version has its own id. */
const r2Key = (upload: Pick<Upload, 'id' | 'version_id' | 'user_id'>) =>
  `u/${upload.user_id}/${upload.id}/${upload.version_id}`

const r2Upload = (bucket: R2Bucket, upload: Upload) => bucket.resumeMultipartUpload(r2Key(upload), upload.r2_upload_id)

export async function startUpload(
  db: Database,
  bucket: R2Bucket,
  userId: string,
  file: NewUpload,
): Promise<StartedUpload> {
  if (file.size > MAX_FILE_SIZE) throw new Failure(413, 'too_large')
  await requireDestination(db, userId, file)

  const now = Date.now()
  const upload = { ...file, id: uuidv7(now), version_id: uuidv7(now), user_id: userId, created_at: now }
  const { uploadId } = await bucket.createMultipartUpload(r2Key(upload))
  await db.batch([
    db.insert(uploads).values({ ...upload, r2_upload_id: uploadId }),
    // Forget abandoned uploads. R2 drops their parts by itself after a week.
    db.delete(uploads).where(and(eq(uploads.user_id, userId), lt(uploads.created_at, now - WEEK))),
  ])
  return { id: upload.id, part_size: PART_SIZE }
}

export async function uploadPart(
  db: Database,
  bucket: R2Bucket,
  userId: string,
  uploadId: string,
  partNumber: number,
  bytes: ArrayBuffer,
): Promise<UploadedPart> {
  const upload = await findUpload(db, userId, uploadId)
  const { etag } = await r2Upload(bucket, upload).uploadPart(partNumber, bytes)
  return { partNumber, etag }
}

/** Joins the parts and turns the upload into an item with its first version. */
export async function completeUpload(
  db: Database,
  bucket: R2Bucket,
  userId: string,
  uploadId: string,
  parts: UploadedPart[],
): Promise<Created> {
  const upload = await findUpload(db, userId, uploadId)
  const { size } = await r2Upload(bucket, upload).complete(parts)
  if (size !== upload.size) {
    await cancelUpload(db, bucket, userId, uploadId)
    throw new Failure(400, 'invalid_parts')
  }

  const { id, version_id, space_id, parent_id, area, name } = upload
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
    db.insert(itemVersions).values({
      id: version_id,
      item_id: id,
      r2_key: r2Key(upload),
      size,
      sha256: await sha256(bucket, r2Key(upload)),
      created_at: now,
    }),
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
  await r2Upload(bucket, upload)
    .abort()
    .catch(() => {}) // Already joined or already gone.
  await bucket.delete(r2Key(upload))
  await db.delete(uploads).where(eq(uploads.id, upload.id))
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

/** Hashes a stored object as it streams past, so a large file never has to fit in memory. */
async function sha256(bucket: R2Bucket, key: string): Promise<string> {
  const object = await bucket.get(key)
  if (!object) throw new Error('the uploaded object is missing')
  const digest = new crypto.DigestStream('SHA-256')
  await object.body.pipeTo(digest)
  const hash = new Uint8Array(await digest.digest)
  return [...hash].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}
