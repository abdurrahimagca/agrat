import { and, gt, isNull, or } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/d1'
import * as schema from './schema'

export * from './schema'

export const database = (d1: D1Database) => drizzle(d1, { schema })
export type Database = ReturnType<typeof database>

/** Matches items that haven't been deleted and haven't expired from the Inbox. */
export const isLive = () => {
  const { deleted_at, expires_at } = schema.items
  return and(isNull(deleted_at), or(isNull(expires_at), gt(expires_at, Date.now())))
}
