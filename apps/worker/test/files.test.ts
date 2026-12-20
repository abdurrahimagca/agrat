import { expect, test } from 'bun:test'
import { Database } from 'bun:sqlite'
import { Hono } from 'hono'
import { files, byteRange } from '../src/routes/files'
import type { AppContext, Env, User } from '../src/env'

test('byte ranges clip, support suffixes and reject unsatisfiable requests', () => {
  expect(byteRange('bytes=1-10', 4)).toEqual({ offset: 1, length: 3 })
  expect(byteRange('bytes=-2', 4)).toEqual({ offset: 2, length: 2 })
  expect(byteRange('bytes=3-', 4)).toEqual({ offset: 3, length: 1 })
  for (const r of ['bytes=4-', 'bytes=-0', 'bytes=-', 'bytes=2-1', 'bytes=1-2,3-4']) {
    expect(byteRange(r, 4)).toBeNull()
  }
})

const sql = await Bun.file(new URL('../migrations/0001_init.sql',import.meta.url)).text()

test('content lookup enforces ownership and returns conditional, partial and invalid range responses',async () => {
  const db = new Database(':memory:')
  db.exec(sql)
  db.exec(`INSERT INTO users(id,email,created_at) VALUES('alice','a',1),('bob','b',1);
    INSERT INTO spaces VALUES('space','alice','Library',0,1);
    INSERT INTO items(id,user_id,space_id,kind,area,name,current_version_id,created_at,updated_at)
      VALUES('doc','alice','space','file','library','file','v',1,1);
    INSERT INTO item_versions VALUES('v','doc','key',5,'hash',1);`)
  const env = {
    DB: { prepare: (q: string) => ({ bind: (...values: string[]) => ({ first: () => db.query(q).get(...values) }) }) },
    FILES: {
      get(path: string, options?: { range: {offset: number; length: number} }) {
        expect(path).toBe('key')
        const r = options?.range
        return { body: r ? 'hello'.slice(r.offset,r.offset+r.length) : 'hello' }
      },
    },
  } as unknown as Env
  const app = new Hono<AppContext>()
  let owner = 'bob'
  app.use('*', async (c,next) => { c.set('user',{ id: owner } as User); await next() })
  app.route('/',files)
  const get = (headers = {}) => app.request('/items/doc/content',{headers},env)
  expect((await get()).status).toBe(404)
  expect((await app.request('/items/doc/versions',{method:'POST'},env)).status).toBe(404)
  expect((await app.request('/uploads?space_id=space&area=inbox&name=x',{method:'POST'},env)).status).toBe(404)
  owner = 'alice'
  const part = await get({ range: 'bytes=1-3' })
  expect(part.status).toBe(206)
  expect(part.headers.get('Content-Range')).toBe('bytes 1-3/5')
  expect(await part.text()).toBe('ell')
  expect((await get({ 'if-none-match': '"hash"' })).status).toBe(304)
  expect((await get({ range: 'bytes=10-' })).status).toBe(416)
  expect(await (await get({ range: 'bytes=1-3', 'if-range': '"stale"' })).text()).toBe('hello')
  db.close()
})
