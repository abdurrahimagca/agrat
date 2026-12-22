import { eq } from 'drizzle-orm'
import { users, type Database } from '../db'
import { listSpaces } from '../spaces/service'
import type { Me, ReaderSettings, User } from './schemas'

export async function getMe(db: Database, user: User): Promise<Me> {
  return { user, spaces: await listSpaces(db, user.id) }
}

export async function saveReaderSettings(db: Database, userId: string, settings: ReaderSettings) {
  await db.update(users).set({ reader_settings: settings }).where(eq(users.id, userId))
}
