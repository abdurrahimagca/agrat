import { expect, test } from 'bun:test'
import { Database } from 'bun:sqlite'
import app from '../src'

test('tokens require interactive creation, expire, and can be revoked', async () => {
  const db = new Database(':memory:')
  db.exec(await Bun.file(new URL('../migrations/0001_init.sql', import.meta.url)).text())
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
  function request(path: string, method = 'GET', token?: string) {
    return app.request(
      'http://localhost/api/' + path,
      {
        method,
        headers: {
          'content-type': 'application/json',
          ...(token ? { authorization: 'Bearer ' + token } : {}),
        },
        body: method === 'POST' ? '{"name":"Test"}' : undefined,
      },
      { DB, ENVIRONMENT: 'development', DEV_USER_EMAIL: 'person@example.com' },
    )
  }
  const res = await request('tokens', 'POST')
  expect(res.status).toBe(201)
  const { token, id } = (await res.json()) as { token: string; id: string }
  expect((await request('me', 'GET', token)).status).toBe(200)
  expect((await request('tokens', 'POST', token)).status).toBe(403)
  expect(await (await request('tokens')).text()).not.toContain(token)
  db.exec('UPDATE api_tokens SET expires_at=1')
  expect((await request('me', 'GET', token)).status).toBe(401)
  db.exec('UPDATE api_tokens SET expires_at=NULL')
  expect((await request('tokens/' + id, 'DELETE')).status).toBe(200)
  expect((await request('me', 'GET', token)).status).toBe(401)
})
