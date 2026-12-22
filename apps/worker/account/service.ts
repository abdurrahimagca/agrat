import type { Database } from '../db'
import { listSpaces } from '../spaces/service'
import type { Me, User } from './schemas'

export async function getMe(db: Database, user: User): Promise<Me> {
  return { user, spaces: await listSpaces(db, user.id) }
}
