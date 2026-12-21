import { Database, type SQLQueryBindings } from 'bun:sqlite'
import { expect, test } from 'bun:test'
import { Hono } from 'hono'
import type { AppContext, Env } from '../src/env'
import { notes } from '../src/routes/notes'

const schema = await Bun.file(new URL('../migrations/0001_init.sql', import.meta.url)).text()

export function fixture() {
  const sql = new Database(':memory:')
  sql.run(schema)
  sql.run(`
    INSERT INTO users(id,email,created_at) VALUES('u','me',1), ('x','other',1);
    INSERT INTO spaces VALUES('s','u','Space',1,1);
    INSERT INTO items(id,user_id,space_id,area,kind,name,created_at,updated_at)
      VALUES('n','u','s','inbox','note','Note',1,1), ('other','x','s','inbox','note','Private',1,1);
  `)
  const objects = new Map<string, Uint8Array>()
  const env = {
    DB: {
      prepare(query: string) {
        const stmt = sql.query(query)
        return {
          bind: (...args: SQLQueryBindings[]) => ({
            first: () => stmt.get(...args),
            all: () => ({ results: stmt.all(...args) }),
            run: () => ({ meta: stmt.run(...args) }),
          }),
        }
      },
      batch: sql.transaction((items: { run: () => unknown }[]) => items.map(i => i.run())),
    },
    FILES: {
      put: (key: string, bytes: Uint8Array) => objects.set(key, bytes),
      get: (key: string) => ({ text: () => new TextDecoder().decode(objects.get(key)) }),
      delete: (key: string) => objects.delete(key),
    },
  } as unknown as Env
  const app = new Hono<AppContext>()
  app.use('*', async (c, next) => {
    c.set('user', { id: 'u', name: null, email: 'me', bytes_used: 0, created_at: 1 })
    await next()
  })
  app.route('/', notes)
  const request = (path: string, init?: RequestInit) => app.request(path, init, env)
  const save = (text: string, version_id: string | null = null, id = 'n') =>
    request('/items/' + id + '/note', { method: 'PUT', body: JSON.stringify({ text, version_id }) })
  return { app, sql, request, save }
}

test('saves immutable Markdown versions, replaces the search index and rejects stale edits', async () => {
  const { save, request, sql } = fixture()
  const { version_id } = await (await save('# Old')).json() as { version_id: string }
  expect(version_id).toBeTruthy()
  expect((await save('stale')).status).toBe(409)
  expect((await save('New', version_id)).status).toBe(200)
  expect(await (await request('/items/n/note?version=' + version_id)).json()).toEqual({ text: '# Old', version_id })
  expect(sql.query('SELECT text FROM item_text').all()).toEqual([{ text: 'New' }])
})

test('rejects foreign reads and writes', async () => {
  const { request, save } = fixture()
  expect((await request('/items/other/note')).status).toBe(404)
  expect((await save('x', null, 'other')).status).toBe(404)
})

import { citation, cite } from '../../citations'
import { citations } from '../src/routes/citations'

test('backlinks follow saved note occurrences, filtering inaccessible targets and stale edits', async () => {
  const { app, sql, request, save } = fixture()
  app.route('/', citations)
  sql.run("INSERT INTO items(id,user_id,space_id,area,kind,name,created_at,updated_at) VALUES('p','u','s','library','file','Paper',1,1)")
  const anchor = { kind: 'pdf', page: 5, quote: 'A / B? 🎼' }
  const url = cite('p', 'v', anchor)
  expect(citation(url)).toEqual({ id: 'p', version: 'v', anchor })
  expect(citation('#/cite/p/v/%')).toBeUndefined()
  const { version_id } = await (await save('intro\n[quote](<' + url + '>)\n' + cite('other', 'v', anchor))).json() as { version_id: string }
  expect(version_id).toBeTruthy()
  expect((await save('conflict')).status).toBe(409)
  expect(sql.query('SELECT to_item_id FROM links').all()).toEqual([{ to_item_id: 'p' }])
  expect(await (await request('/items/p/citations')).json()).toMatchObject({ backlinks: [{ id: 'n', name: 'Note', line: 2 }] })
  expect((await request('/items/other/citations')).status).toBe(404)
  await save('removed', version_id)
  expect(sql.query('SELECT * FROM links').all()).toEqual([])
})
