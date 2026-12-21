import type { z } from 'zod'
import type { Database } from '../db'
import type { User } from '../env'
import { listSpaces } from '../spaces/service'
import type { Me } from './schemas'

export async function getMe(db: Database, user: User): Promise<z.output<typeof Me>> {
  return { user, spaces: await listSpaces(db, user.id) }
}
