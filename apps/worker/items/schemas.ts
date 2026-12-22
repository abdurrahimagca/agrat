import { z } from 'zod'
import { createInsertSchema, createSelectSchema } from 'drizzle-zod'
import { items } from '../db/schema'
import { Id, Name } from '../lib/schemas'

export const Item = createSelectSchema(items)
  .pick({ id: true, parent_id: true, area: true, kind: true, format: true, name: true, updated_at: true })
  .meta({ id: 'Item' })
export type Item = z.output<typeof Item>

export const ItemList = z.object({ items: Item.array() })
export type ItemList = z.output<typeof ItemList>

export const NewItem = createInsertSchema(items, { space_id: Id, name: Name })
  .pick({ space_id: true, area: true, name: true })
  .extend({ parent_id: Id.nullable().default(null), kind: z.enum(['folder', 'note']) })
export type NewItem = z.output<typeof NewItem>
