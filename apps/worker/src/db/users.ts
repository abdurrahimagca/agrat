import type { User } from '../env'
import { uuidv7 } from '../id'

/**
 * Returns the user for a login identity, creating the user, the identity and a
 * default space on first sign-in. An existing user with the same email is linked
 * only when the provider has verified that email.
 */
export async function findOrCreateUser(
  db: D1Database,
  ident: { provider: string; subject: string; email: string; emailVerified: boolean },
): Promise<User> {
  const now = Date.now()
  const found = await db
    .prepare(
      `SELECT u.id, u.email, u.name, u.bytes_used, u.created_at, i.id AS identity_id
         FROM identities i JOIN users u ON u.id = i.user_id
        WHERE i.provider = ? AND i.subject = ? AND u.deleted_at IS NULL`,
    )
    .bind(ident.provider, ident.subject)
    .first<User & { identity_id: string }>()

  if (found) {
    await db.prepare('UPDATE identities SET last_used_at = ? WHERE id = ?').bind(now, found.identity_id).run()
    const { identity_id: _, ...user } = found
    return user
  }

  const byEmail = ident.emailVerified
    ? await db
        .prepare('SELECT id FROM users WHERE email = ? AND deleted_at IS NULL')
        .bind(ident.email)
        .first<{ id: string }>()
    : null

  const userId = byEmail?.id ?? uuidv7(now)
  const stmts: D1PreparedStatement[] = []
  if (!byEmail) {
    stmts.push(
      db
        .prepare('INSERT OR IGNORE INTO users (id, email, created_at) VALUES (?, ?, ?)')
        .bind(userId, ident.email, now),
      db
        .prepare(
          `INSERT INTO spaces (id, user_id, name, position, created_at)
           SELECT ?, u.id, 'Personal', 0, ? FROM users u
            WHERE u.email = ? AND NOT EXISTS (SELECT 1 FROM spaces s WHERE s.user_id = u.id)`,
        )
        .bind(uuidv7(now), now, ident.email),
    )
  }
  stmts.push(
    db
      .prepare(
        `INSERT OR IGNORE INTO identities (id, user_id, provider, subject, email, email_verified, created_at, last_used_at)
         SELECT ?, id, ?, ?, ?, ?, ?, ? FROM users WHERE email = ? AND deleted_at IS NULL`,
      )
      .bind(uuidv7(now), ident.provider, ident.subject, ident.email, ident.emailVerified ? 1 : 0, now, now, ident.email),
  )
  await db.batch(stmts)

  // Re-read: a concurrent first request may have won the race.
  const user = await db
    .prepare(
      `SELECT u.id, u.email, u.name, u.bytes_used, u.created_at
         FROM identities i JOIN users u ON u.id = i.user_id
        WHERE i.provider = ? AND i.subject = ?`,
    )
    .bind(ident.provider, ident.subject)
    .first<User>()
  if (!user) throw new Error('user provisioning failed')
  return user
}
