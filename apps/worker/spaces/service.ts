import { and, eq, max, sql } from 'drizzle-orm'
import { spaces, type Database } from '../db'
import { Failure } from '../lib/errors'
import { uuidv7 } from '../lib/id'
import type { Created } from '../lib/schemas'
import type { Space } from './schemas'

export async function listSpaces(db: Database, userId: string): Promise<Space[]> {
  return db
    .select({ id: spaces.id, name: spaces.name, position: spaces.position })
    .from(spaces)
    .where(eq(spaces.user_id, userId))
    .orderBy(spaces.position)
}

/** Adds a space after the user's other spaces. */
export async function createSpace(db: Database, userId: string, name: string): Promise<Created> {
  const now = Date.now()
  const id = uuidv7(now)
  const nextPosition = db
    .select({ position: sql`coalesce(${max(spaces.position)} + 1, 0)` })
    .from(spaces)
    .where(eq(spaces.user_id, userId))
  await db.insert(spaces).values({ id, user_id: userId, name, position: sql`(${nextPosition})`, created_at: now })
  return { id }
}

/** Throws not_found unless the user owns the space. */
export async function requireSpace(db: Database, userId: string, spaceId: string) {
  const space = await db
    .select({ id: spaces.id })
    .from(spaces)
    .where(and(eq(spaces.id, spaceId), eq(spaces.user_id, userId)))
    .get()
  if (!space) throw new Failure(404, 'not_found')
}
