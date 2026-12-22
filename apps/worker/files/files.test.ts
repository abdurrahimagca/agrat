import { beforeAll, expect, test } from 'vitest'
import { as, env } from '../test/client'
import { MAX_FILE_SIZE, type StartedUpload } from './schemas'

const alice = as('alice@example.com')
const bob = as('bob@example.com')

let spaceId: string
beforeAll(async () => {
  spaceId = (await (await alice.me.$get()).json()).spaces[0]!.id
})

const start = (name: string, size: number, extra: { parent_id?: string; area?: 'inbox' | 'library' } = {}) =>
  alice.uploads.$post({ json: { space_id: spaceId, area: 'library', name, size, ...extra } })

const started = async (name: string, size: number, extra = {}) =>
  (await (await start(name, size, extra)).json()) as StartedUpload

const keyOf = (url: string) => new URL(url).pathname.replace('/agrat-files/', '')

/** Stands in for the browser's PUT to the signed URL, because tests have no S3 endpoint. */
const send = (url: string, bytes: Uint8Array<ArrayBuffer>) => env.FILES.put(keyOf(url), bytes)

const complete = (uploadId: string, user = alice) => user.uploads[':uploadId'].complete.$post({ param: { uploadId } })
const cancel = (uploadId: string, user = alice) => user.uploads[':uploadId'].$delete({ param: { uploadId } })

/** Uploads a whole file the way the web app does, and returns the item's id. */
async function upload(name: string, bytes: Uint8Array<ArrayBuffer>, extra = {}) {
  const { id, url } = await started(name, bytes.length, extra)
  await send(url, bytes)
  expect((await complete(id)).status).toBe(201)
  return id
}

const content = (itemId: string, headers: Record<string, string> = {}, user = alice) =>
  user.items[':itemId'].content.$get({ param: { itemId } }, { headers })

const text = (value: string) => new TextEncoder().encode(value)
const listItems = async () =>
  (await (await alice.spaces[':spaceId'].items.$get({ param: { spaceId } })).json()).items

test('an uploaded file is an item that can be read back', async () => {
  const id = await upload('Hello.txt', text('hello world'))
  expect((await listItems()).find((i) => i.id === id)).toMatchObject({ kind: 'file', format: 'txt', name: 'Hello.txt' })

  const res = await content(id)
  expect(res.status).toBe(200)
  expect(await res.text()).toBe('hello world')
  expect(res.headers.get('content-type')).toBe('text/plain; charset=utf-8')
  expect(res.headers.get('content-length')).toBe('11')
})

test('the upload URL is signed, short-lived and only for this file', async () => {
  const { id, url } = await started('Signed.txt', 1)
  const { origin, pathname, searchParams } = new URL(url)
  expect(origin + pathname).toMatch(new RegExp(`^https://r2.test/agrat-files/u/[^/]+/${id}/[^/]+$`))
  expect(searchParams.get('X-Amz-Expires')).toBe('3600')
  expect(searchParams.get('X-Amz-Signature')).toMatch(/^[0-9a-f]{64}$/)
})

test('ranges and cached copies', async () => {
  const id = await upload('Range.txt', text('0123456789'))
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
  const res = await content(await upload("It's *mine*.html", text('<script>alert(1)</script>')))
  expect(res.headers.get('content-security-policy')).toContain('sandbox')
  expect(res.headers.get('x-content-type-options')).toBe('nosniff')
  expect(res.headers.get('content-disposition')).toBe("attachment; filename*=UTF-8''It%27s%20%2amine%2a.html")
})

test('an upload can go into a folder, and only a matching one', async () => {
  const json = { space_id: spaceId, area: 'library', kind: 'folder', name: 'Papers' } as const
  const folder = await (await alice.items.$post({ json })).json()
  const id = await upload('Inside.txt', text('x'), { parent_id: folder.id })
  expect((await listItems()).find((i) => i.id === id)?.parent_id).toBe(folder.id)

  const wrongArea = await start('Outside.txt', 1, { parent_id: folder.id, area: 'inbox' })
  expect(await wrongArea.json()).toEqual({ error: 'invalid_parent' })
})

test('sizes are checked', async () => {
  expect((await start('Empty.txt', 0)).status).toBe(400)
  expect((await start('Huge.bin', MAX_FILE_SIZE + 1)).status).toBe(413)
})

test('an upload can only be completed once the whole file is there', async () => {
  const { id, url } = await started('Partial.txt', 10)
  const early = await complete(id)
  expect(early.status).toBe(409)
  expect(await early.json()).toEqual({ error: 'upload_incomplete' })

  await send(url, text('12345'))
  expect((await complete(id)).status).toBe(409)
  expect((await listItems()).some((i) => i.id === id)).toBe(false)

  await send(url, text('1234567890'))
  expect((await complete(id)).status).toBe(201)
})

test('a cancelled upload is gone', async () => {
  const { id, url } = await started('Cancel.txt', 1)
  await send(url, text('x'))
  expect((await cancel(id)).status).toBe(204)
  expect(await env.FILES.head(keyOf(url))).toBeNull()
  expect((await cancel(id)).status).toBe(404)
})

test('starting an upload cleans up the ones abandoned over a day ago', async () => {
  const old = await started('Old.txt', 1)
  const recent = await started('Recent.txt', 1)
  await send(old.url, text('x'))
  await send(recent.url, text('x'))
  const dayAgo = Date.now() - 25 * 60 * 60 * 1000
  await env.DB.prepare('UPDATE uploads SET created_at = ? WHERE id = ?').bind(dayAgo, old.id).run()

  await started('Next.txt', 1)
  expect(await env.FILES.head(keyOf(old.url))).toBeNull()
  expect((await complete(old.id)).status).toBe(404)
  expect((await complete(recent.id)).status).toBe(201)
})

test("other people can't read a file, or touch an upload", async () => {
  const id = await upload('Private.txt', text('secret'))
  expect((await content(id, {}, bob)).status).toBe(404)

  const mine = await started('Mine.txt', 1)
  expect((await complete(mine.id, bob)).status).toBe(404)
  expect((await cancel(mine.id, bob)).status).toBe(404)
  const json = { space_id: spaceId, area: 'library', name: 'x.txt', size: 1 } as const
  expect((await bob.uploads.$post({ json })).status).toBe(404)
})

test('finished uploads count towards the bytes used', async () => {
  const used = async () => (await (await alice.me.$get()).json()).user.bytes_used
  const before = await used()
  await upload('Count.txt', text('12345'))
  expect(await used()).toBe(before + 5)
})
