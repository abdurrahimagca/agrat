import { beforeAll, expect, test, vi } from 'vitest'
import { as, env } from '../test/client'

const alice = as('alice@example.com')
const bob = as('bob@example.com')

let spaceId: string
beforeAll(async () => {
  spaceId = (await (await alice.me.$get()).json()).spaces[0]!.id
})

async function createNote() {
  const json = { space_id: spaceId, area: 'inbox', kind: 'note', name: 'Ideas' } as const
  return (await (await alice.items.$post({ json })).json()).id
}

async function upload(name: string, body: string) {
  const res = await alice.files.$post({ query: { space_id: spaceId, area: 'library', name } }, { init: { body } })
  return ((await res.json()) as { id: string }).id
}

const read = (itemId: string) => alice.items[':itemId'].content.$get({ param: { itemId } })

const save = (itemId: string, body: string, etag?: string | null, user = alice) =>
  user.items[':itemId'].content.$put({ param: { itemId } }, { init: { body }, headers: etag ? { 'if-match': etag } : {} })

/** Saves and returns the new version's ETag. */
async function saved(itemId: string, body: string, etag?: string | null) {
  const res = await save(itemId, body, etag)
  expect(res.status).toBe(204)
  return res.headers.get('etag')!
}

const versions = async (itemId: string) =>
  (await env.DB.prepare('SELECT size FROM item_versions WHERE item_id = ? ORDER BY id').bind(itemId).all()).results.map(
    (version) => version.size,
  )

const objects = async (itemId: string) =>
  (await env.FILES.list()).objects.filter((object) => object.key.includes(itemId)).length

test('a note starts empty and keeps what is written in it', async () => {
  const id = await createNote()
  expect((await read(id)).status).toBe(204)

  const etag = await saved(id, '# İlk not')
  const res = await read(id)
  expect(await res.text()).toBe('# İlk not')
  expect(res.headers.get('etag')).toBe(etag)
  expect(res.headers.get('content-type')).toBe('text/markdown; charset=utf-8')
  expect(res.headers.get('content-disposition')).toContain('Ideas.md')
})

test("a save can't overwrite a version it didn't start from", async () => {
  const id = await createNote()
  const first = await saved(id, 'one')
  await saved(id, 'two', first)

  for (const old of [first, null]) {
    const res = await save(id, 'three', old)
    expect(res.status).toBe(412)
    expect(await res.json()).toEqual({ error: 'changed_elsewhere' })
  }
  expect(await (await read(id)).text()).toBe('two')
})

test('of two saves at the same moment, one wins and nothing is left of the other', async () => {
  const id = await createNote()
  const results = await Promise.all([save(id, 'a'), save(id, 'b')])
  expect(results.map((res) => res.status).sort()).toEqual([204, 412])
  expect(await versions(id)).toHaveLength(1)
  expect(await objects(id)).toBe(1)
})

test('saves share a version for ten minutes, and the uploaded one is always kept', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  const id = await upload('Draft.md', '1')
  let etag = (await read(id)).headers.get('etag')
  vi.advanceTimersByTime(1000)
  etag = await saved(id, '22', etag)
  etag = await saved(id, '333', etag)
  expect(await versions(id)).toEqual([1, 3])

  vi.advanceTimersByTime(11 * 60 * 1000)
  await saved(id, '4444', etag)
  expect(await versions(id)).toEqual([1, 3, 4])
  expect(await objects(id)).toBe(3)
  vi.useRealTimers()
})

test('the bytes used follow what is stored', async () => {
  const used = async () => (await (await alice.me.$get()).json()).user.bytes_used
  const id = await createNote()
  const before = await used()
  const etag = await saved(id, '12345')
  await saved(id, '123', etag)
  expect(await used()).toBe(before + 3)
})

test('a compressed response has a weak ETag, which works too', async () => {
  const id = await createNote()
  const etag = await saved(id, 'one')
  await saved(id, 'two', `W/${etag}`)
})

test('only your own text can be saved, up to 5 MB', async () => {
  const id = await createNote()
  expect((await save(id, 'x', null, bob)).status).toBe(404)
  expect((await save(id, 'x'.repeat(5 * 1024 * 1024 + 1))).status).toBe(413)
  const image = await upload('Photo.png', 'x')
  expect(await (await save(image, 'x', (await read(image)).headers.get('etag'))).json()).toEqual({ error: 'not_editable' })
})
