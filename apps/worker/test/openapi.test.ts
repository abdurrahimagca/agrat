import { expect, test } from 'vitest'
import { as } from './client'
import committed from '../openapi.json'

const alice = as('alice@example.com')

test('the OpenAPI document covers every route', async () => {
  const res = await alice['openapi.json'].$get()
  const spec = (await res.json()) as { paths: Record<string, Record<string, unknown>> }
  expect(Object.keys(spec.paths).sort()).toEqual([
    '/files',
    '/items',
    '/items/{itemId}/content',
    '/items/{itemId}/page',
    '/items/{itemId}/position',
    '/me',
    '/me/reader-settings',
    '/spaces',
    '/spaces/{spaceId}/items',
  ])
})

test('openapi.json is up to date (run bun run openapi in apps/worker)', async () => {
  const live = await (await alice['openapi.json'].$get()).json()
  expect(live).toEqual(committed)
})
