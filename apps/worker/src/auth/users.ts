import { and, eq, getTableColumns, isNull, notExists, sql } from 'drizzle-orm'
import { identities, spaces, users, type Database } from '../db'
import type { User } from '../env'
import { Failure } from '../lib/http'
import { uuidv7 } from '../lib/id'

export type Identity = { provider: string; subject: string; email: string; emailVerified: boolean }

const { deleted_at: _, ...userColumns } = getTableColumns(users)

/**
 * Returns the user for a login identity, creating the user, the identity and a
 * default space on first sign-in. An existing user with the same email is linked
 * only when the provider has verified that email.
 */
export async function findOrCreateUser(db: Database, ident: Identity): Promise<User> {
  const now = Date.now()
  const known = await db
    .select({ ...userColumns, identity_id: identities.id })
    .from(identities)
    .innerJoin(users, eq(users.id, identities.user_id))
    .where(
      and(eq(identities.provider, ident.provider), eq(identities.subject, ident.subject), isNull(users.deleted_at)),
    )
    .get()
  if (known) {
    const { identity_id, ...user } = known
    await db.update(identities).set({ last_used_at: now }).where(eq(identities.id, identity_id))
    return user
  }

  const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, ident.email)).get()
  if (existing && !ident.emailVerified) throw new Failure(409, 'email_in_use')

  // Concurrent first requests may race. Each insert is a no-op if another request got there first.
  const userId = existing?.id ?? uuidv7(now)
  await db.batch([
    db.insert(users).values({ id: userId, email: ident.email, created_at: now }).onConflictDoNothing(),
    db
      .insert(identities)
      .values({
        id: uuidv7(now),
        user_id: sql`(SELECT ${users.id} FROM ${users} WHERE ${users.email} = ${ident.email})`,
        provider: ident.provider,
        subject: ident.subject,
        email: ident.email,
        email_verified: ident.emailVerified,
        created_at: now,
        last_used_at: now,
      })
      .onConflictDoNothing(),
  ])
  const user = await db
    .select(userColumns)
    .from(identities)
    .innerJoin(users, eq(users.id, identities.user_id))
    .where(and(eq(identities.provider, ident.provider), eq(identities.subject, ident.subject)))
    .get()
  if (!user) throw new Error('user provisioning failed')

  await db.insert(spaces).select(
    db
      .select({
        id: sql`${uuidv7(now)}`.as('id'),
        user_id: users.id,
        name: sql`'Personal'`.as('name'),
        position: sql`0`.as('position'),
        created_at: sql`${now}`.as('created_at'),
      })
      .from(users)
      .where(and(eq(users.id, user.id), notExists(db.select().from(spaces).where(eq(spaces.user_id, user.id))))),
  )
  return user
}
