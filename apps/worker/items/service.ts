import { and, asc, desc, eq, sql } from 'drizzle-orm'
import { isLive, items, type Database } from '../db'
import { Failure } from '../lib/errors'
import { uuidv7 } from '../lib/id'
import type { Created } from '../lib/schemas'
import { requireSpace } from '../spaces/service'
import type { Destination, ItemList, NewItem, ReadingPosition } from './schemas'

/** Every live item in the space as a flat list, folders first. The client builds the tree from parent_id. */
export async function listItems(db: Database, userId: string, spaceId: string): Promise<ItemList> {
  const list = await db
    .select({
      id: items.id,
      parent_id: items.parent_id,
      area: items.area,
      kind: items.kind,
      format: items.format,
      name: items.name,
      position: items.position,
      progress: items.progress,
      updated_at: items.updated_at,
    })
    .from(items)
    .where(and(eq(items.user_id, userId), eq(items.space_id, spaceId), isLive()))
    .orderBy(desc(eq(items.kind, 'folder')), asc(sql`${items.name} COLLATE NOCASE`))
  return { items: list }
}

export async function createItem(db: Database, userId: string, item: NewItem): Promise<Created> {
  await requireDestination(db, userId, item)

  const now = Date.now()
  const id = uuidv7(now)
  await db.insert(items).values({
    ...item,
    id,
    user_id: userId,
    format: item.kind === 'note' ? 'md' : null,
    created_at: now,
    updated_at: now,
  })
  return { id }
}

/** Remembers where the user stopped reading. Leaves updated_at alone, because the item itself didn't change. */
export async function savePosition(db: Database, userId: string, itemId: string, at: ReadingPosition) {
  const saved = await db
    .update(items)
    .set(at)
    .where(and(eq(items.id, itemId), eq(items.user_id, userId), isLive()))
    .returning({ id: items.id })
  if (!saved.length) throw new Failure(404, 'not_found')
}

/** Throws unless the space is the user's own and the parent, if any, is a live folder in the same space and area. */
export async function requireDestination(db: Database, userId: string, to: Destination) {
  await requireSpace(db, userId, to.space_id)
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
        isLive(),
      ),
    )
    .get()
  if (!parent) throw new Failure(400, 'invalid_parent')
}
