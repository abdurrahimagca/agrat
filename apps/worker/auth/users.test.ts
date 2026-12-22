import { eq } from 'drizzle-orm'
import { expect, test } from 'vitest'
import { database, identities } from '../db'
import { env } from '../test/client'
import { findOrCreateUser } from './users'

const db = database(env.DB)
const login = (provider: string, email: string, emailVerified = true) => ({
  provider,
  subject: `${provider}-${email}`,
  email,
  emailVerified,
})

test('a second login with the same verified email is the same user', async () => {
  const first = await findOrCreateUser(db, login('cf_access', 'ali@example.com'))
  const second = await findOrCreateUser(db, login('google', 'ali@example.com'))
  expect(second.id).toBe(first.id)
})

test('an unverified email cannot take over a user', async () => {
  await findOrCreateUser(db, login('cf_access', 'bea@example.com'))
  await expect(findOrCreateUser(db, login('github', 'bea@example.com', false))).rejects.toThrow('email_in_use')
})

test('last_used_at is written at most once an hour', async () => {
  const cem = login('cf_access', 'cem@example.com')
  const lastUsed = async () => {
    await findOrCreateUser(db, cem)
    return (await db.select().from(identities).where(eq(identities.subject, cem.subject)).get())!.last_used_at!
  }
  const setLastUsed = (time: number) =>
    db.update(identities).set({ last_used_at: time }).where(eq(identities.subject, cem.subject))
  await lastUsed()

  const recent = Date.now() - 10 * 60 * 1000
  await setLastUsed(recent)
  expect(await lastUsed()).toBe(recent)

  const old = Date.now() - 2 * 60 * 60 * 1000
  await setLastUsed(old)
  expect(await lastUsed()).toBeGreaterThan(old)
})
