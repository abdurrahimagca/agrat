import { basename } from 'node:path'

export function client(env = process.env) {
  const origin = new URL(env.AGRAT_URL || 'https://agrat.space')
  if (origin.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(origin.hostname))
    throw Error('HTTPS required')
  if (!env.AGRAT_TOKEN) throw Error('Set AGRAT_TOKEN')
  const headers = new Headers({ authorization: 'Bearer ' + env.AGRAT_TOKEN })
  if (env.CF_ACCESS_CLIENT_ID && env.CF_ACCESS_CLIENT_SECRET) {
    headers.set('CF-Access-Client-Id', env.CF_ACCESS_CLIENT_ID)
    headers.set('CF-Access-Client-Secret', env.CF_ACCESS_CLIENT_SECRET)
  } else if (env.CF_ACCESS_JWT) headers.set('Cookie', 'CF_Authorization=' + env.CF_ACCESS_JWT)
  async function request(path: string, method = 'GET', body?: object): Promise<unknown> {
    const h = new Headers(headers)
    if (body)
      h.set(
        'Content-Type',
        body instanceof Blob ? body.type || 'application/octet-stream' : 'application/json',
      )
    const res = await fetch(new URL('/api/' + path, origin), {
      method,
      headers: h,
      redirect: 'manual',
      body: body instanceof Blob ? body : JSON.stringify(body),
    })
    if (!res.ok) throw Error(method + ' ' + path.split('?')[0] + ' failed (' + res.status + ')')
    return res.json()
  }
  const id = (value: string) => {
    if (!/^[\w-]+$/.test(value)) throw Error('Invalid ID')
    return value
  }
  return {
    list: (space?: string) => request(space ? 'spaces/' + id(space) + '/items' : 'me'),
    search: (q: string) => request('search?q=' + encodeURIComponent(q)),
    text: (item: string) => request('items/' + id(item) + '/text'),
    annotations: (item: string) => request('items/' + id(item) + '/annotations'),
    comment: (item: string, body: string, anchor: object) =>
      request('items/' + id(item) + '/annotations', 'POST', { kind: 'comment', anchor, body }),
    async note(space_id: string, name: string, text: string) {
      const item = (await request('items', 'POST', { space_id, name, area: 'inbox', kind: 'note' })) as {
        id: string
      }
      try {
        await request('items/' + id(item.id) + '/note', 'PUT', { text, version_id: null })
      } catch {
        throw Error('Created note ' + item.id + ' but could not save its text')
      }
      return item
    },
    upload: (space_id: string, path: string) =>
      request(
        'uploads?' + new URLSearchParams({ space_id, name: basename(path), area: 'inbox' }),
        'POST',
        Bun.file(path),
      ),
  }
}
