import { z } from 'zod'
import { createInsertSchema } from 'drizzle-zod'
import { uploads } from '../db/schema'
import { Id, Name } from '../lib/schemas'

export const MAX_FILE_SIZE = 1024 * 1024 * 1024 // 1 GiB. R2 takes up to 5 GiB in one PUT.

export const NewUpload = createInsertSchema(uploads, { space_id: Id, name: Name, size: z.number().int().min(1) })
  .pick({ space_id: true, area: true, name: true, size: true })
  .extend({ parent_id: Id.nullable().default(null) })
export type NewUpload = z.output<typeof NewUpload>

export const StartedUpload = z.object({ id: Id, url: z.url().describe('PUT the file here within an hour') })
export type StartedUpload = z.output<typeof StartedUpload>

export const UploadParams = z.object({ uploadId: Id })
export const FileParams = z.object({ itemId: Id })
