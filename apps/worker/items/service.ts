import { and, asc, desc, eq, sql } from 'drizzle-orm'
import { isLive, items, type Database } from '../db'
import { Failure } from '../lib/errors'
import { uuidv7 } from '../lib/id'
import type { Created } from '../lib/schemas'
import { requireSpace } from '../spaces/service'
import type { ItemList, NewItem } from './schemas'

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
      updated_at: items.updated_at,
    })
    .from(items)
    .where(and(eq(items.user_id, userId), eq(items.space_id, spaceId), isLive()))
    .orderBy(desc(eq(items.kind, 'folder')), asc(sql`${items.name} COLLATE NOCASE`))
  return { items: list }
}

export async function createItem(db: Database, userId: string, item: NewItem): Promise<Created> {
  await requireSpace(db, userId, item.space_id)
  if (item.parent_id) await requireParent(db, userId, item, item.parent_id)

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

/** Throws invalid_parent unless the parent is the user's own live folder, in the same space and area as the item. */
async function requireParent(db: Database, userId: string, item: NewItem, parentId: string) {
  const parent = await db
    .select({ id: items.id })
    .from(items)
    .where(
      and(
        eq(items.id, parentId),
        eq(items.user_id, userId),
        eq(items.space_id, item.space_id),
        eq(items.area, item.area),
        eq(items.kind, 'folder'),
        isLive(),
      ),
    )
    .get()
  if (!parent) throw new Failure(400, 'invalid_parent')
}
