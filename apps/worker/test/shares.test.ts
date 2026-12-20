import { expect, test } from 'bun:test'
import { Database } from 'bun:sqlite'
import app from '../src'
import { sign } from '../src/auth/share'

async function setup() {
  const db = new Database(':memory:')
  for (const file of ['0001_init', '0018_share_limits']) {
    db.exec(await Bun.file(new URL('../migrations/' + file + '.sql', import.meta.url)).text())
  }
  const DB = {
    prepare(sql: string) {
      const q = db.prepare(sql)
      return {
        bind: (...p: string[]) => ({
          first: () => q.get(...p),
          all: () => ({ results: q.all(...p) }),
          run: () => ({ meta: q.run(...p) }),
        }),
      }
    },
    batch: (queries: { run(): unknown }[]) => queries.map((q) => q.run()),
  }
  function request(
    path: string,
    body?: object | URLSearchParams,
    cookie = '',
    method = body ? 'POST' : 'GET',
  ) {
    const form = body instanceof URLSearchParams
    return app.request(
      'https://localhost' + path,
      {
        method,
        headers: {
          'content-type': form ? 'application/x-www-form-urlencoded' : 'application/json',
          origin: 'https://localhost',
          cookie,
        },
        body: form ? body : JSON.stringify(body),
      },
      {
        DB,
        ENVIRONMENT: 'development',
        DEV_USER_EMAIL: 'person@example.com',
        SHARE_SECRET: 'test',
        TURNSTILE_SECRET: 'test',
        TURNSTILE_SITE_KEY: 'test',
      },
    )
  }
  const { spaces } = (await (await request('/api/me')).json()) as { spaces: { id: string }[] }
  const { id: item } = (await (
    await request('/api/items', {
      space_id: spaces[0].id,
      kind: 'note',
      area: 'inbox',
      name: '<script>bad()</script>',
    })
  ).json()) as { id: string }
  const options = { item, annotations: true, comments: true, download: false, expires: null }
  async function create(password = '') {
    const res = await request('/api/shares', { ...options, password })
    expect(res.status).toBe(201)
    return '/share/' + ((await res.json()) as { slug: string }).slug
  }
  return { db, request, create, options }
}

test('shares enforce ownership, expiration and revocation without exposing arbitrary HTML', async () => {
  const { db, request, create, options } = await setup()
  expect((await request('/api/shares', { ...options, item: 'other' })).status).toBe(404)
  const path = await create()
  const res = await request(path)
  expect(res.status).toBe(200)
  expect(await res.text()).toContain('&lt;script&gt;')
  db.exec('UPDATE shares SET expires_at=1')
  expect((await request(path)).status).toBe(404)
  db.exec('UPDATE shares SET expires_at=NULL')
  const { shares } = (await (await request('/api/shares')).json()) as { shares: { id: string }[] }
  expect((await request('/api/shares/' + shares[0].id, undefined, '', 'DELETE')).status).toBe(200)
  expect((await request(path)).status).toBe(404)
})

test('signed cookie unlocks only one link and failed attempts are limited', async () => {
  const { request, create } = await setup()
  const path = await create('correct')
  expect((await request(path)).status).toBe(401)
  expect((await request(path + '/content')).status).toBe(401)
  const unlock = await request(path, new URLSearchParams({ password: 'correct' }))
  expect(unlock.status).toBe(303)
  const cookie = unlock.headers.get('set-cookie')!.split(';')[0]
  expect((await request(path, undefined, cookie)).status).toBe(200)
  expect((await request(await create('correct'), undefined, cookie)).status).toBe(401)
  for (let i = 0; i < 4; i++)
    expect((await request(path, new URLSearchParams({ password: 'wrong' }))).status).toBe(401)
  expect((await request(path, new URLSearchParams({ password: 'wrong' }))).status).toBe(429)
})

test('guest comments are scoped by share and author', async () => {
  const { request, create, db } = await setup()
  const path = await create()
  const other = await create()
  const data = new URLSearchParams({ name: 'Reader', body: 'A comment' })
  expect((await request(path + '/comments', data)).status).toBe(400)
  db.prepare(
    "INSERT INTO guests(id,share_id,display_name,created_at) SELECT 'guest',id,'Reader',1 FROM shares WHERE slug=?",
  ).run(path.slice(7))
  const cookie = 'guest=' + encodeURIComponent(await sign('test', 'guest:' + path.slice(7), 'guest'))
  expect((await request(path + '/comments', data, cookie)).status).toBe(303)
  expect(await (await request(path)).text()).toContain('A comment')
  expect(await (await request(other)).text()).not.toContain('A comment')
  const row = db.query('SELECT id FROM annotations').get() as { id: string }
  expect((await request(path + '/comments/' + row.id, data)).status).toBe(403)
  expect(
    (await request(path + '/comments/' + row.id, new URLSearchParams({ remove: '1' }), cookie)).status,
  ).toBe(303)
  expect(await (await request(path)).text()).not.toContain('A comment')
})
