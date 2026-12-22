import { expect, test } from 'vitest'
import { as } from './client'
import committed from '../openapi.json'

const alice = as('alice@example.com')

test('the OpenAPI document covers every route', async () => {
  const res = await alice['openapi.json'].$get()
  const spec = (await res.json()) as { paths: Record<string, Record<string, unknown>> }
  expect(Object.keys(spec.paths).sort()).toEqual([
    '/items',
    '/items/{itemId}/content',
    '/me',
    '/spaces',
    '/spaces/{spaceId}/items',
    '/uploads',
    '/uploads/{uploadId}',
    '/uploads/{uploadId}/complete',
    '/uploads/{uploadId}/parts/{partNumber}',
  ])
})

test('openapi.json is up to date (run bun run openapi in apps/worker)', async () => {
  const live = await (await alice['openapi.json'].$get()).json()
  expect(live).toEqual(committed)
})
