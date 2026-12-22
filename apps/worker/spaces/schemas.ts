import { z } from 'zod'
import { createInsertSchema, createSelectSchema } from 'drizzle-zod'
import { spaces } from '../db/schema'
import { Id, Name } from '../lib/schemas'

export const Space = createSelectSchema(spaces).pick({ id: true, name: true, position: true }).meta({ id: 'Space' })
export type Space = z.output<typeof Space>

export const NewSpace = createInsertSchema(spaces, { name: Name }).pick({ name: true })

export const SpaceParams = z.object({ spaceId: Id })
