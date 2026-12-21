import { drizzle } from 'drizzle-orm/d1'
import { and, gt, isNull, or } from 'drizzle-orm'
import * as schema from './schema'

export * from './schema'
export const database = (d1: D1Database) => drizzle(d1, { schema })
export type Database = ReturnType<typeof database>

/** Items that haven't been deleted and haven't expired from the Inbox. */
export const live = (now = Date.now()) =>
  and(isNull(schema.items.deleted_at), or(isNull(schema.items.expires_at), gt(schema.items.expires_at, now)))!
