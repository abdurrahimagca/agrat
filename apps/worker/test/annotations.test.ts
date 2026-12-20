import { Database } from 'bun:sqlite'
import { expect, test } from 'bun:test'
import { Hono } from 'hono'
import type { AppContext } from '../src/env'
import { api } from '../src/routes/api'

function fixture() {
  const db = new Database(':memory:')
  db.exec(require('node:fs').readFileSync(import.meta.dir + '/../migrations/0001_init.sql','utf8'))
  db.exec(`INSERT INTO users(id,email,created_at) VALUES ('one','one',0),('two','two',0);
    INSERT INTO spaces VALUES ('space','one','s',0,0);
    INSERT INTO items(id,user_id,space_id,area,kind,name,created_at,updated_at)
    VALUES ('note','one','space','library','note','Note',0,0)`)
  const DB = {
    prepare(sql: string) {
      const stmt = db.prepare(sql)
      return { bind: (...args: (string | number | null)[]) => ({
        first: () => stmt.get(...args),
        all: () => ({ results: stmt.all(...args) }),
        run: () => ({ meta: stmt.run(...args) }),
      }) }
    },
  }
  const app = new Hono<AppContext>()
  app.use('*', async (c, next) => {
    c.set('user', { id: c.req.header('owner')!, name: null, email: '', bytes_used: 0, created_at: 0 })
    await next()
  })
  app.route('/api', api)
  return (method: string, body?: unknown, suffix = '', owner = 'one') =>
    app.request('/api/items/note/annotations' + suffix,
      { method, headers: { owner, 'content-type': 'application/json' }, body: JSON.stringify(body) }, { DB })
}

const comment = { kind: 'comment', body: 'Read', anchor: { kind: 'md', start: 0, end: 3, quote: 'abc' } }
test('owner can annotate, edit and flag a missing anchor without losing the comment', async () => {
  const request = fixture()
  const res = await request('POST', comment)
  expect(res.status).toBe(201)
  const path = '/' + (await res.json() as { id: string }).id
  expect((await request('PATCH', { body: 'Edited', orphaned: true }, path)).status).toBe(204)
  expect(await (await request('GET')).json()).toMatchObject({
    annotations: [{ ...comment, body: 'Edited', orphaned_at: expect.any(Number) }],
  })
  expect((await request('DELETE', undefined, path)).status).toBe(204)
  expect(await (await request('GET')).json()).toMatchObject({ annotations: [] })
})
test('all operations require item ownership', async () => {
  const request = fixture()
  const path = '/' + (await (await request('POST', comment)).json() as { id: string }).id
  for (const method of ['GET','POST','PATCH','DELETE']) {
    const suffix = method === 'PATCH' || method === 'DELETE' ? path : ''
    const body = method === 'POST' ? comment : method === 'PATCH' ? { body: 'changed' } : undefined
    expect((await request(method, body, suffix, 'two')).status).toBe(404)
  }
})
test('invalid locations and ink are rejected', async () => {
  const request = fixture()
  for (const anchor of [{ kind:'pdf', page:0 }, { kind:'epub', cfi:'' }, { ...comment.anchor, start:4 }]) {
    expect((await request('POST', { ...comment, anchor })).status).toBe(400)
  }
  expect((await request('POST', { kind:'ink', anchor:{ kind:'page',page:1 }, body:'{}' })).status).toBe(400)
})

test('roundtrips PDF, EPUB, CSV and ink without modifying document content', async () => {
  const request = fixture()
  const entries = [
    { kind: 'highlight', anchor: { ...comment.anchor, kind: 'pdf', page: 1, quads: [[0, .2, .3, .4]] } },
    { kind: 'highlight', anchor: { kind:'epub', cfi:'epubcfi(/6/2)', quote:'Chapter' } },
    { kind: 'highlight', anchor: { kind:'csv', from:[0,0], to:[1,2] } },
    { kind: 'ink', anchor: { kind:'page', page:2 },
      body: JSON.stringify({ surface:'sketch', points:[[.2,.8,.5]], width:.01 }) },
  ]
  for (const entry of entries) expect((await request('POST', entry)).status).toBe(201)
  const { annotations } = await (await request('GET')).json() as { annotations: unknown[] }
  for (const entry of entries) expect(annotations).toContainEqual(expect.objectContaining(entry))
})
