import { z } from 'zod'
import { createInsertSchema } from 'drizzle-zod'
import { uploads } from '../db/schema'
import { Id, Name } from '../lib/schemas'

export const PART_SIZE = 8 * 1024 * 1024 // R2 needs at least 5 MiB for every part but the last.
export const MAX_PARTS = 128
export const MAX_FILE_SIZE = PART_SIZE * MAX_PARTS // 1 GiB

export const NewUpload = createInsertSchema(uploads, { space_id: Id, name: Name, size: z.number().int().min(1) })
  .pick({ space_id: true, area: true, name: true, size: true })
  .extend({ parent_id: Id.nullable().default(null) })
export type NewUpload = z.output<typeof NewUpload>

export const StartedUpload = z.object({
  id: Id,
  part_size: z.number().int().describe('Every part has this many bytes, except the last, which has the rest'),
})
export type StartedUpload = z.output<typeof StartedUpload>

const PartNumber = z.number().int().min(1).max(MAX_PARTS)

// The names are R2's, which takes the list as it is.
export const UploadedPart = z.object({ partNumber: PartNumber, etag: z.string().min(1).max(256) })
export type UploadedPart = z.output<typeof UploadedPart>

export const UploadedParts = z.object({ parts: UploadedPart.array().min(1).max(MAX_PARTS) })

export const UploadParams = z.object({ uploadId: Id })
export const PartParams = z.object({ uploadId: Id, partNumber: z.coerce.number().pipe(PartNumber) })
export const FileParams = z.object({ itemId: Id })
