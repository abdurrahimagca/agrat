import { z } from 'zod'
import { areas, kinds } from '../db/schema'
import { Id, Name } from '../lib/schemas'

const Area = z.enum(areas)

export const Item = z
  .object({
    id: Id,
    parent_id: Id.nullable(),
    area: Area,
    kind: z.enum(kinds),
    format: z.string().nullable(),
    name: z.string(),
    updated_at: z.number().int(),
  })
  .meta({ id: 'Item' })

export const ItemList = z.object({ items: Item.array() })

export const NewItem = z.object({
  space_id: Id,
  parent_id: Id.nullable().default(null),
  area: Area,
  kind: z.enum(['folder', 'note']),
  name: Name,
})
