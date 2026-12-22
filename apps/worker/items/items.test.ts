import { expect, test } from 'vitest'
import { as } from '../test/client'

const alice = as('alice@example.com')
const bob = as('bob@example.com')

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

test('the reading position is remembered, for your own items only', async () => {
  const space = (await (await alice.me.$get()).json()).spaces[0]!
  const json = { space_id: space.id, area: 'library', kind: 'note', name: 'long read' } as const
  const { id } = await (await alice.items.$post({ json })).json()
  const save = (user: typeof alice, progress: number) =>
    user.items[':itemId'].position.$put({ param: { itemId: id }, json: { position: 'epubcfi(/6/4)', progress } })

  expect((await save(alice, 0.25)).status).toBe(204)
  expect((await save(bob, 0.9)).status).toBe(404)
  expect((await save(alice, 2)).status).toBe(400)

  const { items } = await (await alice.spaces[':spaceId'].items.$get({ param: { spaceId: space.id } })).json()
  expect(items.find((i) => i.id === id)).toMatchObject({ position: 'epubcfi(/6/4)', progress: 0.25 })
})
