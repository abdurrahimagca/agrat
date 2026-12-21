import type { User } from '../env'

export async function digest(secret: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret))
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
}

export async function authenticate(db: D1Database, authorization: string) {
  const bearer = /^Bearer (agrat_[a-f0-9]{64})$/i.exec(authorization)
  if (!bearer) return null
  const now = Date.now()
  const row = await db
    .prepare(
      `SELECT u.id,u.email,u.name,u.bytes_used,u.created_at,t.id AS token_id
    FROM api_tokens t JOIN users u ON t.user_id=u.id
    WHERE token_hash=? AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>?)
    AND u.deleted_at IS NULL AND t.scopes='library'`,
    )
    .bind(await digest(bearer[1]), now)
    .first<User & { token_id: string }>()
  if (!row) return null
  const { token_id, ...user } = row
  await db
    .prepare('UPDATE api_tokens SET last_used_at=? WHERE id=? AND user_id=?')
    .bind(now, token_id, user.id)
    .run()
  return user
}
