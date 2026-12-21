import { test, expect } from 'bun:test'
import { Database } from 'bun:sqlite'
import { Hono } from 'hono'
import type { AppContext } from '../src/env'
import { library } from '../src/routes/library'

function fixture() {
  const db = new Database(':memory:')
  for (const migration of ['0001_init', '0002_features']) {
    db.run('PRAGMA foreign_keys=ON')
    db.exec(require('node:fs').readFileSync(import.meta.dir + '/../migrations/' + migration + '.sql', 'utf8'))
  }
  for (const id of ['a', 'b']) {
    db.run('INSERT INTO users(id,email,created_at) VALUES(?,?,0)', [id, id + '@test.local'])
    db.run('INSERT INTO spaces VALUES(?,?,?,0,0)', [id, id, id])
  }
  const app = new Hono<AppContext>()
  app.use('*', async (c, next) => {
    c.set('user', { id: 'a', name: null, email: 'a@test.local', created_at: 0, bytes_used: 0 })
    await next()
  })
  app.route('/', library)
  const bindings = {
    FILES: { put() {}, delete() {} },
    DB: {
      prepare(sql: string) {
        return {
          bind(...params: string[]) {
            const stmt = db.prepare(sql)
            return {
              first: () => stmt.get(...params),
              all: () => ({ results: stmt.all(...params) }),
              run: () => ({ meta: stmt.run(...params) }),
            }
          },
        }
      },
      batch(queries: { run(): unknown }[]) {
        return db.transaction(() => queries.map((q) => q.run()))()
      },
    },
  }
  async function call(path: string, method = 'GET', data?: object) {
    const response = await app.request(path, { method, body: JSON.stringify(data) }, bindings)
    return { status: response.status, ...((await response.json()) as { id: string; results: unknown[] }) }
  }
  return { db, call }
}

test('quick captures enforce owner, size, expiry and keep', async () => {
  const { db, call } = fixture()
  expect((await call('/spaces/b/capture', 'POST', { text: 'test' })).status).toBe(404)
  expect((await call('/spaces/a/capture', 'POST', { text: 'x'.repeat(201) })).status).toBe(400)
  const { id } = await call('/spaces/a/capture', 'POST', { text: 'title\npassage' })
  expect((await call('/search?q=passage')).results).toHaveLength(1)
  expect((await call('/items/' + id + '/inbox', 'POST', { action: 'keep' })).status).toBe(200)
  expect(db.query('SELECT area,expires_at FROM items').get()).toEqual({ area: 'library', expires_at: null })
  db.run('UPDATE items SET expires_at=1')
  expect((await call('/search?q=passage')).results).toEqual([])
})

test('collections do not move source items or expose another user', async () => {
  const { db, call } = fixture()
  const { id } = await call('/spaces/a/collections', 'POST', { name: 'Books' })
  expect((await call('/spaces/b/collections', 'POST', { name: 'Books' })).status).toBe(404)
  const { id: item } = await call('/spaces/a/capture', 'POST', { text: 'test' })
  const path = '/collections/' + id
  await call(path + '/items/' + item, 'PUT')
  expect((await call('/spaces/a/collections')).results[0]).toMatchObject({ item_id: item })
  await call(path, 'PATCH', { name: 'Reading' })
  expect((await call('/spaces/a/collections')).results[0]).toMatchObject({ name: 'Reading' })
  await call(path, 'DELETE')
  expect(db.query('SELECT area FROM items').get()).toEqual({ area: 'inbox' })
  expect(db.query('SELECT * FROM collection_items').all()).toEqual([])
})

test('versioned index invalidates on updates and rejects stale writes', async () => {
  const { db, call } = fixture()
  const { id } = await call('/spaces/a/capture', 'POST', { text: 'title' })
  db.run("UPDATE items SET current_version_id='new'")
  const data = { version: 'new', sections: [{ locator: 'page:2', text: 'hello world' }] }
  expect((await call('/search/' + id, 'PUT', data)).status).toBe(200)
  expect((await call('/search?q=hell')).results[0]).toMatchObject({ locator: 'page:2' })
  db.run("UPDATE items SET current_version_id='newer'")
  expect((await call('/search?q=hell')).results).toEqual([])
  expect((await call('/search/' + id, 'PUT', data)).status).toBe(409)
})
