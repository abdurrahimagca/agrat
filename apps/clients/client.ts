import { basename } from 'node:path'
import { hc, type ClientResponse, type parseResponse } from 'hono/client'
import type { Anchor, AppType } from '@agrat/worker/api'

export function client(env = process.env) {
  const origin = new URL(env.AGRAT_URL || 'https://agrat.space')
  if (origin.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(origin.hostname))
    throw Error('HTTPS required')
  if (!env.AGRAT_TOKEN) throw Error('Set AGRAT_TOKEN')
  const headers: Record<string, string> = { authorization: 'Bearer ' + env.AGRAT_TOKEN }
  if (env.CF_ACCESS_CLIENT_ID && env.CF_ACCESS_CLIENT_SECRET) {
    headers['CF-Access-Client-Id'] = env.CF_ACCESS_CLIENT_ID
    headers['CF-Access-Client-Secret'] = env.CF_ACCESS_CLIENT_SECRET
  } else if (env.CF_ACCESS_JWT) headers['Cookie'] = 'CF_Authorization=' + env.CF_ACCESS_JWT

  // Never follow redirects: an Access login redirect would otherwise look like success.
  const api = hc<AppType>(origin.origin, {
    headers,
    fetch: (input: RequestInfo | URL, init?: RequestInit) => fetch(input, { ...init, redirect: 'manual' }),
  }).api

  type Ok<R extends ClientResponse<any>> = Awaited<ReturnType<typeof parseResponse<R>>>
  async function call<R extends ClientResponse<any>>(what: string, request: Promise<R>): Promise<Ok<R>> {
    const res = await request
    if (!res.ok) throw Error(what + ' failed (' + res.status + ')')
    return (await res.json()) as Ok<R>
  }
  const id = (value: string) => {
    if (!/^[\w-]+$/.test(value)) throw Error('Invalid ID')
    return value
  }
  return {
    list: (space?: string) =>
      space
        ? call('GET spaces/items', api.spaces[':spaceId'].items.$get({ param: { spaceId: id(space) } }))
        : call('GET me', api.me.$get()),
    search: (q: string) => call('GET search', api.search.$get({ query: { q } })),
    text: (item: string) => call('GET items/text', api.items[':id'].text.$get({ param: { id: id(item) } })),
    annotations: (item: string) =>
      call('GET items/annotations', api.items[':itemId'].annotations.$get({ param: { itemId: id(item) } })),
    // The MCP tool takes any anchor shape; the server validates it.
    comment: (item: string, body: string, anchor: object) =>
      call(
        'POST items/annotations',
        api.items[':itemId'].annotations.$post({
          param: { itemId: id(item) },
          json: { kind: 'comment', anchor: anchor as Exclude<Anchor, { kind: 'document' }>, body },
        }),
      ),
    async note(space_id: string, name: string, text: string) {
      const item = await call(
        'POST items',
        api.items.$post({ json: { space_id, name, area: 'inbox', kind: 'note' } }),
      )
      if (!('id' in item)) throw Error('POST items failed')
      try {
        await call(
          'PUT items/note',
          api.items[':id'].note.$put({ param: { id: id(item.id) }, json: { text, version_id: null } }),
        )
      } catch {
        throw Error('Created note ' + item.id + ' but could not save its text')
      }
      return item
    },
    upload(space_id: string, path: string) {
      const file = Bun.file(path)
      const query = { space_id, name: basename(path), area: 'inbox' as const }
      const type = { 'Content-Type': file.type || 'application/octet-stream' }
      return call('POST uploads', api.uploads.$post({ query }, { headers: type, init: { body: file } }))
    },
  }
}
