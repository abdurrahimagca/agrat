import { beforeAll, expect, test } from 'vitest'
import { as, env } from '../test/client'
import { MAX_FILE_SIZE, PART_SIZE, type UploadedPart } from './schemas'

const alice = as('alice@example.com')
const bob = as('bob@example.com')

let spaceId: string
beforeAll(async () => {
  spaceId = (await (await alice.me.$get()).json()).spaces[0]!.id
})

const start = (name: string, size: number, extra: { parent_id?: string; area?: 'inbox' | 'library' } = {}) =>
  alice.uploads.$post({ json: { space_id: spaceId, area: 'library', name, size, ...extra } })

const send = (uploadId: string, partNumber: number, body: Uint8Array<ArrayBuffer>, user = alice) =>
  user.uploads[':uploadId'].parts[':partNumber'].$put(
    { param: { uploadId, partNumber: String(partNumber) } },
    { init: { body } },
  )

const complete = (uploadId: string, parts: UploadedPart[], user = alice) =>
  user.uploads[':uploadId'].complete.$post({ param: { uploadId }, json: { parts } })

/** Uploads a whole file the way the web app does, and returns the item's id. */
async function upload(name: string, bytes: Uint8Array<ArrayBuffer>, extra = {}) {
  const { id, part_size } = (await (await start(name, bytes.length, extra)).json()) as { id: string; part_size: number }
  const parts: UploadedPart[] = []
  for (let offset = 0; offset < bytes.length; offset += part_size) {
    const res = await send(id, parts.length + 1, bytes.slice(offset, offset + part_size))
    parts.push((await res.json()) as UploadedPart)
  }
  expect((await complete(id, parts)).status).toBe(201)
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
  // The SHA-256 of "hello world".
  expect(res.headers.get('etag')).toBe('"b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9"')
})

test('a large file is sent in parts and joined', async () => {
  const bytes = new Uint8Array(PART_SIZE + 1000).map((_, i) => i % 251)
  const id = await upload('Large.bin', bytes)
  // This range starts in the first part and ends in the second.
  const res = await content(id, { range: `bytes=${PART_SIZE - 5}-${PART_SIZE + 4}` })
  expect(res.status).toBe(206)
  expect(new Uint8Array(await res.arrayBuffer())).toEqual(bytes.slice(PART_SIZE - 5, PART_SIZE + 5))
  expect(res.headers.get('content-range')).toBe(`bytes ${PART_SIZE - 5}-${PART_SIZE + 4}/${bytes.length}`)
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

  const { id } = (await (await start('Part.bin', PART_SIZE)).json()) as { id: string }
  const tooLarge = await send(id, 1, new Uint8Array(PART_SIZE + 1))
  expect(tooLarge.status).toBe(413)
  expect(await tooLarge.json()).toEqual({ error: 'too_large' })
})

test('an upload with a part missing is refused and leaves nothing behind', async () => {
  const { id } = (await (await start('Broken.txt', 10)).json()) as { id: string }
  const part = (await (await send(id, 1, text('12345'))).json()) as UploadedPart
  const res = await complete(id, [part])
  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_parts' })

  expect((await listItems()).some((i) => i.id === id)).toBe(false)
  expect((await env.FILES.list()).objects.some((o) => o.key.includes(id))).toBe(false)
})

test('a cancelled upload is gone', async () => {
  const { id } = (await (await start('Cancel.txt', 1)).json()) as { id: string }
  const cancel = () => alice.uploads[':uploadId'].$delete({ param: { uploadId: id } })
  expect((await cancel()).status).toBe(204)
  expect((await cancel()).status).toBe(404)
})

test("other people can't read a file, or touch an upload", async () => {
  const id = await upload('Private.txt', text('secret'))
  expect((await content(id, {}, bob)).status).toBe(404)

  const started = (await (await start('Mine.txt', 1)).json()) as { id: string }
  expect((await send(started.id, 1, text('x'), bob)).status).toBe(404)
  expect((await complete(started.id, [{ partNumber: 1, etag: 'x' }], bob)).status).toBe(404)
  expect((await bob.uploads[':uploadId'].$delete({ param: { uploadId: started.id } })).status).toBe(404)
  const json = { space_id: spaceId, area: 'library', name: 'x.txt', size: 1 } as const
  expect((await bob.uploads.$post({ json })).status).toBe(404)
})

test('finished uploads count towards the bytes used', async () => {
  const used = async () => (await (await alice.me.$get()).json()).user.bytes_used
  const before = await used()
  await upload('Count.txt', text('12345'))
  expect(await used()).toBe(before + 5)
})
