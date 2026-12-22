import { z } from 'zod'
import { createInsertSchema, createSelectSchema } from 'drizzle-zod'
import { items } from '../db/schema'
import { Id, Name } from '../lib/schemas'

export const Item = createSelectSchema(items)
  .pick({
    id: true,
    parent_id: true,
    area: true,
    kind: true,
    format: true,
    name: true,
    position: true,
    progress: true,
    updated_at: true,
  })
  .meta({ id: 'Item' })
export type Item = z.output<typeof Item>

export const ItemList = z.object({ items: Item.array() })
export type ItemList = z.output<typeof ItemList>

export const NewItem = createInsertSchema(items, { space_id: Id, name: Name })
  .pick({ space_id: true, area: true, name: true })
  .extend({ parent_id: Id.nullable().default(null), kind: z.enum(['folder', 'note']) })
export type NewItem = z.output<typeof NewItem>

export const ReadingPosition = z.object({ position: z.string().max(2000), progress: z.number().min(0).max(1) })
export type ReadingPosition = z.output<typeof ReadingPosition>

export const ItemParams = z.object({ itemId: Id })

/** Where in the library something goes. Without a parent it goes at the top of the area. */
export type Destination = Pick<NewItem, 'space_id' | 'area' | 'parent_id'>
