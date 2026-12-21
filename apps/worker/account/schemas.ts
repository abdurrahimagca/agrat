import { z } from 'zod'
import { Id } from '../lib/schemas'
import { Space } from '../spaces/schemas'

export const User = z
  .object({
    id: Id,
    email: z.string(),
    name: z.string().nullable(),
    bytes_used: z.number().int(),
    created_at: z.number().int(),
  })
  .meta({ id: 'User' })

export const Me = z.object({ user: User, spaces: Space.array() })
