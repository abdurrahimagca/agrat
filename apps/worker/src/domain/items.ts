import { and, asc, desc, eq, sql } from 'drizzle-orm'
import type { z } from 'zod'
import { items, live, spaces, type Database } from '../db'
import { Failure, notFound } from '../http'
import { uuidv7 } from '../id'
import type { Created, ItemList, NewItem } from '../schemas'

export async function listItems(db: Database, userId: string, spaceId: string): Promise<z.output<typeof ItemList>> {
  const list = await db
    .select({
      id: items.id,
      parent_id: items.parent_id,
      area: items.area,
      kind: items.kind,
      format: items.format,
      name: items.name,
      updated_at: items.updated_at,
    })
    .from(items)
    .where(and(eq(items.user_id, userId), eq(items.space_id, spaceId), live()))
    .orderBy(desc(eq(items.kind, 'folder')), asc(sql`${items.name} COLLATE NOCASE`))
  return { items: list }
}

export type Destination = Pick<z.output<typeof NewItem>, 'space_id' | 'area' | 'parent_id'>

/** Throws unless the user owns the space and, if given, a live folder in it in the same area. */
export async function checkDestination(db: Database, userId: string, to: Destination) {
  const space = await db
    .select({ id: spaces.id })
    .from(spaces)
    .where(and(eq(spaces.id, to.space_id), eq(spaces.user_id, userId)))
    .get()
  if (!space) throw notFound()
  if (!to.parent_id) return
  const parent = await db
    .select({ id: items.id })
    .from(items)
    .where(
      and(
        eq(items.id, to.parent_id),
        eq(items.user_id, userId),
        eq(items.space_id, to.space_id),
        eq(items.area, to.area),
        eq(items.kind, 'folder'),
        live(),
      ),
    )
    .get()
  if (!parent) throw new Failure(400, 'invalid_parent')
}

export async function createItem(
  db: Database,
  userId: string,
  input: z.output<typeof NewItem>,
): Promise<z.output<typeof Created>> {
  await checkDestination(db, userId, input)
  const now = Date.now()
  const id = uuidv7(now)
  await db.insert(items).values({
    id,
    user_id: userId,
    ...input,
    format: input.kind === 'note' ? 'md' : null,
    created_at: now,
    updated_at: now,
  })
  return { id }
}
