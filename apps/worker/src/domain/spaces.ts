import { eq, max, sql } from 'drizzle-orm'
import type { z } from 'zod'
import { spaces, type Database } from '../db'
import type { User } from '../env'
import { uuidv7 } from '../id'
import type { Created, Me } from '../schemas'

export async function getMe(db: Database, user: User): Promise<z.output<typeof Me>> {
  const list = await db
    .select({ id: spaces.id, name: spaces.name, position: spaces.position })
    .from(spaces)
    .where(eq(spaces.user_id, user.id))
    .orderBy(spaces.position)
  return { user, spaces: list }
}

export async function createSpace(db: Database, userId: string, name: string): Promise<z.output<typeof Created>> {
  const now = Date.now()
  const id = uuidv7(now)
  const next = db
    .select({ position: sql`coalesce(${max(spaces.position)} + 1, 0)` })
    .from(spaces)
    .where(eq(spaces.user_id, userId))
  await db.insert(spaces).values({ id, user_id: userId, name, position: sql`(${next})`, created_at: now })
  return { id }
}
