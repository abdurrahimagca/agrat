// Schemas shared by every feature. Each feature keeps its own in its schemas.ts.
import { z } from 'zod'

export const Id = z.string().min(1).max(64)
export const Name = z.string().trim().min(1).max(200)

export const Problem = z
  .object({
    error: z.string().describe('Machine-readable code such as not_found or invalid_body'),
    issues: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
  })
  .meta({ id: 'Problem' })

export const Created = z.object({ id: Id })
