import { expect, test } from 'vitest'
import { as } from './client'
import committed from '../openapi.json'

const alice = as('alice@example.com')
const bob = as('bob@example.com')

test('first sign-in creates the user and a Personal space, once', async () => {
  const [a, b] = await Promise.all([alice.me.$get(), alice.me.$get()])
  expect(a.status).toBe(200)
  const first = await a.json()
  expect(first.user.email).toBe('alice@example.com')
  expect((await b.json()).user.id).toBe(first.user.id)
  expect((await (await alice.me.$get()).json()).spaces.map((s) => s.name)).toEqual(['Personal'])
})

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

test('items: folders first, parents checked, other users see nothing', async () => {
  const space = (await (await alice.me.$get()).json()).spaces[0]!
  const folder = await (
    await alice.items.$post({ json: { space_id: space.id, area: 'library', kind: 'folder', name: 'Papers' } })
  ).json()
  await alice.items.$post({ json: { space_id: space.id, area: 'library', kind: 'note', name: 'a note' } })
  const nested = await alice.items.$post({
    json: { space_id: space.id, parent_id: folder.id, area: 'library', kind: 'note', name: 'inside' },
  })
  expect(nested.status).toBe(201)
  const wrongArea = await alice.items.$post({
    json: { space_id: space.id, parent_id: folder.id, area: 'inbox', kind: 'note', name: 'x' },
  })
  expect(wrongArea.status).toBe(400)
  expect(await wrongArea.json()).toEqual({ error: 'invalid_parent' })

  const { items } = await (await alice.spaces[':spaceId'].items.$get({ param: { spaceId: space.id } })).json()
  expect(items.map((i) => [i.kind, i.name, i.format])).toEqual([
    ['folder', 'Papers', null],
    ['note', 'a note', 'md'],
    ['note', 'inside', 'md'],
  ])

  const theirs = await bob.spaces[':spaceId'].items.$get({ param: { spaceId: space.id } })
  expect((await theirs.json()).items).toEqual([])
  const intoTheirs = await bob.items.$post({ json: { space_id: space.id, area: 'library', kind: 'note', name: 'x' } })
  expect(intoTheirs.status).toBe(404)
})

test('the OpenAPI document covers every route', async () => {
  const res = await alice['openapi.json'].$get()
  const spec = (await res.json()) as { paths: Record<string, Record<string, unknown>> }
  expect(Object.keys(spec.paths).sort()).toEqual([
    '/items',
    '/me',
    '/spaces',
    '/spaces/{spaceId}/items',
  ])
})

test('openapi.json is up to date (run bun run openapi in apps/worker)', async () => {
  const live = await (await alice['openapi.json'].$get()).json()
  expect(live).toEqual(committed)
})
