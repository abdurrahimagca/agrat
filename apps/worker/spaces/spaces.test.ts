import { expect, test } from 'vitest'
import { as } from '../test/client'

const alice = as('alice@example.com')

test('spaces are appended in order', async () => {
  const created = await alice.spaces.$post({ json: { name: '  Work ' } })
  expect(created.status).toBe(201)
  const { spaces } = await (await alice.me.$get()).json()
  expect(spaces.map((s) => [s.name, s.position])).toEqual([
    ['Personal', 0],
    ['Work', 1],
  ])
})

test('invalid input answers 400 with the failing fields', async () => {
  const res = await alice.spaces.$post({ json: { name: '' } })
  expect(res.status).toBe(400)
  const body = (await res.json()) as unknown as { error: string; issues: { path: string }[] }
  expect(body.error).toBe('invalid_body')
  expect(body.issues.map((i) => i.path)).toEqual(['name'])
})

test('a body that is not JSON answers 400, not 500', async () => {
  for (const body of ['{oops', '']) {
    const res = await alice.spaces.$post({ json: { name: 'x' } }, { init: { body } })
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'invalid_body' })
  }
})
