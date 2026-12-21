// The API contract. Routes validate input against these schemas, declare their responses with them,
// and the OpenAPI spec is generated from them. Domain functions return these types.
import { z } from 'zod'
import { areas, kinds } from './db/schema'

const Id = z.string().min(1).max(64)
const Name = z.string().trim().min(1).max(200)
const Area = z.enum(areas)

export const Problem = z
  .object({
    error: z.string().describe('Machine-readable code such as not_found or invalid_body'),
    issues: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
  })
  .meta({ id: 'Problem' })

export const User = z
  .object({
    id: Id,
    email: z.string(),
    name: z.string().nullable(),
    bytes_used: z.number().int(),
    created_at: z.number().int(),
  })
  .meta({ id: 'User' })

export const Space = z.object({ id: Id, name: z.string(), position: z.number().int() }).meta({ id: 'Space' })
export const Me = z.object({ user: User, spaces: Space.array() })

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

export const Created = z.object({ id: Id })
export const NewSpace = z.object({ name: Name })
export const NewItem = z.object({
  space_id: Id,
  parent_id: Id.nullable().default(null),
  area: Area,
  kind: z.enum(['folder', 'note']),
  name: Name,
})

export const SpaceParams = z.object({ spaceId: Id })
