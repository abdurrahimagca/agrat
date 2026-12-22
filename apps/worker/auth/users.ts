import { and, eq, isNull } from 'drizzle-orm'
import type { User } from '../account/schemas'
import { identities, spaces, users, type Database } from '../db'
import { Failure } from '../lib/errors'
import { uuidv7 } from '../lib/id'

/** One way a person signs in. The same user can have several. */
export type Identity = { provider: string; subject: string; email: string; emailVerified: boolean }

const HOUR = 60 * 60 * 1000

/** Returns the user behind a login. The first time, it creates the user or links the login to one with that email. */
export async function findOrCreateUser(db: Database, identity: Identity): Promise<User> {
  const known = await findByIdentity(db, identity)
  if (known) return known

  try {
    await addIdentity(db, identity)
  } catch (err) {
    // Two first requests can arrive together. Only one can insert, and the other finds that user here.
    const winner = await findByIdentity(db, identity)
    if (winner) return winner
    throw err
  }

  const user = await findByIdentity(db, identity)
  if (!user) throw new Error('user provisioning failed')
  return user
}

async function findByIdentity(db: Database, identity: Identity): Promise<User | null> {
  const row = await db
    .select()
    .from(identities)
    .innerJoin(users, eq(users.id, identities.user_id))
    .where(
      and(
        eq(identities.provider, identity.provider),
        eq(identities.subject, identity.subject),
        isNull(users.deleted_at),
      ),
    )
    .get()
  if (!row) return null

  await markUsed(db, row.identities)
  const { deleted_at, ...user } = row.users
  return user
}

/** Records when a login was last used, at most once an hour so that most requests don't write to the database. */
async function markUsed(db: Database, identity: typeof identities.$inferSelect) {
  const now = Date.now()
  if (now - (identity.last_used_at ?? 0) < HOUR) return
  await db.update(identities).set({ last_used_at: now }).where(eq(identities.id, identity.id))
}

/** Links the login to the user with the same email, or creates a new user with a Personal space. */
async function addIdentity(db: Database, identity: Identity) {
  const now = Date.now()
  const newIdentity = (userId: string) =>
    db.insert(identities).values({
      id: uuidv7(now),
      user_id: userId,
      provider: identity.provider,
      subject: identity.subject,
      email: identity.email,
      email_verified: identity.emailVerified,
      created_at: now,
      last_used_at: now,
    })

  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.email, identity.email), isNull(users.deleted_at)))
    .get()

  if (existing) {
    // Otherwise anyone could take over an account by claiming its email.
    if (!identity.emailVerified) throw new Failure(409, 'email_in_use')
    await newIdentity(existing.id)
    return
  }

  // A batch is one transaction, so a user never exists without their login and space.
  const userId = uuidv7(now)
  await db.batch([
    db.insert(users).values({ id: userId, email: identity.email, created_at: now }),
    newIdentity(userId),
    db.insert(spaces).values({ id: uuidv7(now), user_id: userId, name: 'Personal', position: 0, created_at: now }),
  ])
}
