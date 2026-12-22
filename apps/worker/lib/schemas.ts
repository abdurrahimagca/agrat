// Schemas shared by every feature. Each feature keeps its own in its schemas.ts.
// A schema and its type have the same name: Created.parse(x) uses the schema, `x: Created` uses the type.
import { z } from 'zod'

export const Id = z.string().min(1).max(64)
export const Name = z.string().trim().min(1).max(200)

export const Created = z.object({ id: Id })
export type Created = z.output<typeof Created>

/** Every error code the API answers with. */
export const ErrorCode = z.enum([
  'invalid_body',
  'invalid_query',
  'invalid_path',
  'invalid_parent',
  'invalid_range',
  'not_editable',
  'changed_elsewhere',
  'too_large',
  'unauthorized',
  'api_token_required',
  'auth_not_configured',
  'not_found',
  'email_in_use',
  'request_failed',
  'internal',
])
export type ErrorCode = z.output<typeof ErrorCode>

export const Problem = z
  .object({
    error: ErrorCode,
    issues: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
  })
  .meta({ id: 'Problem' })
