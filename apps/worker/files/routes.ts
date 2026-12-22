import { Hono } from 'hono'
import type { AppContext } from '../env'
import { binary, doc, empty, input, json } from '../lib/http'
import { Created } from '../lib/schemas'
import { findFile, serveFile } from './content'
import { FileParams, NewFile } from './schemas'
import { uploadFile } from './upload'

export const files = new Hono<AppContext>()
  .post(
    '/files',
    doc({
      id: 'uploadFile',
      summary: 'Upload a file of up to 100 MB',
      tag: 'files',
      bytesIn: true,
      responses: { 201: json(Created, 'The new item') },
      errors: [404],
    }),
    input('query', NewFile),
    async (c) => {
      const file = c.req.valid('query')
      return c.json(await uploadFile(c.var.db, c.env.FILES, c.var.user.id, file, c.req.raw.body), 201)
    },
  )
  .get(
    '/items/:itemId/content',
    doc({
      id: 'getContent',
      summary: 'The bytes of a file. Supports Range and If-None-Match',
      tag: 'files',
      responses: { 200: binary('The whole file'), 206: binary('The requested range'), 304: empty('Not modified') },
      errors: [404, 416],
    }),
    input('param', FileParams),
    async (c) => {
      const file = await findFile(c.var.db, c.var.user.id, c.req.valid('param').itemId)
      return serveFile(c.env.FILES, file, {
        range: c.req.header('range'),
        ifRange: c.req.header('if-range'),
        ifNoneMatch: c.req.header('if-none-match'),
      })
    },
  )
