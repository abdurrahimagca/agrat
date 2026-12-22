import { beforeAll, expect, test } from 'vitest'
import { as, env } from '../test/client'

const alice = as('alice@example.com')
const bob = as('bob@example.com')

let spaceId: string
beforeAll(async () => {
  spaceId = (await (await alice.me.$get()).json()).spaces[0]!.id
})

const post = (name: string, body: BodyInit, extra: { parent_id?: string; area?: 'inbox' | 'library' } = {}, user = alice) =>
  user.files.$post({ query: { space_id: spaceId, area: 'library', name, ...extra } }, { init: { body } })

/** Uploads a file and returns the item's id. */
async function upload(name: string, body: BodyInit, extra = {}) {
  const res = await post(name, body, extra)
  expect(res.status).toBe(201)
  return ((await res.json()) as { id: string }).id
}

const content = (itemId: string, headers: Record<string, string> = {}, user = alice) =>
  user.items[':itemId'].content.$get({ param: { itemId } }, { headers })

const listItems = async () =>
  (await (await alice.spaces[':spaceId'].items.$get({ param: { spaceId } })).json()).items

test('an uploaded file is an item that can be read back', async () => {
  const id = await upload('Hello.txt', 'hello world')
  expect((await listItems()).find((i) => i.id === id)).toMatchObject({ kind: 'file', format: 'txt', name: 'Hello.txt' })

  const res = await content(id)
  expect(res.status).toBe(200)
  expect(await res.text()).toBe('hello world')
  expect(res.headers.get('content-type')).toBe('text/plain; charset=utf-8')
  expect(res.headers.get('content-length')).toBe('11')
})

test('ranges and cached copies', async () => {
  const id = await upload('Range.txt', '0123456789')
  const etag = (await content(id)).headers.get('etag')!

  expect(await (await content(id, { range: 'bytes=-3' })).text()).toBe('789')
  expect((await content(id, { 'if-none-match': etag })).status).toBe(304)
  expect(await (await content(id, { range: 'bytes=0-1', 'if-range': etag })).text()).toBe('01')
  expect(await (await content(id, { range: 'bytes=0-1', 'if-range': '"old"' })).text()).toBe('0123456789')

  const outside = await content(id, { range: 'bytes=10-' })
  expect(outside.status).toBe(416)
  expect(await outside.json()).toEqual({ error: 'invalid_range' })
})

test('an uploaded page cannot run as part of the app', async () => {
  const res = await content(await upload("It's *mine*.html", '<script>alert(1)</script>'))
  expect(res.headers.get('content-security-policy')).toContain('sandbox')
  expect(res.headers.get('x-content-type-options')).toBe('nosniff')
  expect(res.headers.get('content-disposition')).toBe("attachment; filename*=UTF-8''It%27s%20%2amine%2a.html")
})

test('an upload can go into a folder, and only a matching one', async () => {
  const json = { space_id: spaceId, area: 'library', kind: 'folder', name: 'Papers' } as const
  const folder = await (await alice.items.$post({ json })).json()
  const id = await upload('Inside.txt', 'x', { parent_id: folder.id })
  expect((await listItems()).find((i) => i.id === id)?.parent_id).toBe(folder.id)

  const wrongArea = await post('Outside.txt', 'x', { parent_id: folder.id, area: 'inbox' })
  expect(await wrongArea.json()).toEqual({ error: 'invalid_parent' })
})

test('an empty file can be uploaded', async () => {
  const res = await content(await upload('Empty.txt', ''))
  expect(res.status).toBe(200)
  expect(await res.text()).toBe('')
})

test('a refused upload stores nothing', async () => {
  const count = async () => (await env.FILES.list()).objects.length
  const before = await count()
  expect((await post('x.txt', 'x', { parent_id: 'missing' })).status).toBe(400)
  expect((await post('', 'x')).status).toBe(400)
  expect(await count()).toBe(before)
})

test("other people can't read a file, or upload into the space", async () => {
  const id = await upload('Private.txt', 'secret')
  expect((await content(id, {}, bob)).status).toBe(404)
  expect((await post('x.txt', 'x', {}, bob)).status).toBe(404)
})

test('uploads count towards the bytes used', async () => {
  const used = async () => (await (await alice.me.$get()).json()).user.bytes_used
  const before = await used()
  await upload('Count.txt', '12345')
  expect(await used()).toBe(before + 5)
})

test('an HTML file runs as a page of its own, and nothing else does', async () => {
  const page = (itemId: string, user = alice) => user.items[':itemId'].page.$get({ param: { itemId } })
  const id = await upload('App.html', '<script>1</script>')
  const res = await page(id)
  expect(res.headers.get('content-type')).toBe('text/html; charset=utf-8')
  expect(res.headers.get('content-disposition')).toBeNull()
  const policy = res.headers.get('content-security-policy')!
  expect(policy).toMatch(/^sandbox .*allow-scripts/)
  expect(policy).not.toContain('allow-same-origin') // It would run as the app.

  expect((await page(id, bob)).status).toBe(404)
  expect((await page(await upload('Drawing.svg', '<svg/>'))).status).toBe(404)
})
