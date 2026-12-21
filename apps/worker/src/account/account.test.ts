import { expect, test } from 'vitest'
import { as } from '../../test/client'

test('first sign-in creates the user and a Personal space, once', async () => {
  const alice = as('alice@example.com')
  const [a, b] = await Promise.all([alice.me.$get(), alice.me.$get()])
  expect(a.status).toBe(200)
  const first = await a.json()
  expect(first.user.email).toBe('alice@example.com')
  expect((await b.json()).user.id).toBe(first.user.id)
  expect((await (await alice.me.$get()).json()).spaces.map((s) => s.name)).toEqual(['Personal'])
})
