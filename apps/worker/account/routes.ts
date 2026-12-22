import { Hono } from 'hono'
import type { AppContext } from '../env'
import { doc, empty, input, json } from '../lib/http'
import { Me, ReaderSettings } from './schemas'
import { getMe, saveReaderSettings } from './service'

export const account = new Hono<AppContext>()
  .get(
    '/me',
    doc({
      id: 'getMe',
      summary: 'The signed-in user and their spaces',
      tag: 'account',
      responses: { 200: json(Me, 'OK') },
    }),
    async (c) => c.json(await getMe(c.var.db, c.var.user), 200),
  )
  .put(
    '/me/reader-settings',
    doc({
      id: 'saveReaderSettings',
      summary: 'Replace how documents look while reading',
      tag: 'account',
      responses: { 204: empty('Saved') },
    }),
    input('json', ReaderSettings),
    async (c) => {
      await saveReaderSettings(c.var.db, c.var.user.id, c.req.valid('json'))
      return c.body(null, 204)
    },
  )
