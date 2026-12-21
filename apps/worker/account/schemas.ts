import { z } from 'zod'
import { createSelectSchema } from 'drizzle-zod'
import { users } from '../db/schema'
import { Space } from '../spaces/schemas'

export const User = createSelectSchema(users).omit({ deleted_at: true }).meta({ id: 'User' })
export const Me = z.object({ user: User, spaces: Space.array() })
