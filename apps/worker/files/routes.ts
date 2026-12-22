import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import type { AppContext } from '../env'
import { ItemParams } from '../items/schemas'
import { binary, doc, empty, input, json } from '../lib/http'
import { Failure } from '../lib/errors'
import { Created } from '../lib/schemas'
import { findFile, serveFile, servePage } from './content'
import { MAX_TEXT_SIZE, saveText } from './save'
import { NewFile } from './schemas'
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
      responses: {
        200: binary('The whole file'),
        204: empty('A note nothing was written in yet'),
        206: binary('The requested range'),
        304: empty('Not modified'),
      },
      errors: [404, 416],
    }),
    input('param', ItemParams),
    async (c) => {
      const file = await findFile(c.var.db, c.var.user.id, c.req.valid('param').itemId)
      return serveFile(c.env.FILES, file, {
        range: c.req.header('range'),
        ifRange: c.req.header('if-range'),
        ifNoneMatch: c.req.header('if-none-match'),
      })
    },
  )
  .put(
    '/items/:itemId/content',
    doc({
      id: 'saveText',
      summary: 'Save a note or a text file. If-Match is the ETag of the version that was edited',
      tag: 'files',
      bytesIn: true,
      responses: { 204: empty('Saved. ETag is the new version') },
      errors: [404, 412, 413],
    }),
    input('param', ItemParams),
    bodyLimit({
      maxSize: MAX_TEXT_SIZE,
      onError: () => {
        throw new Failure(413, 'too_large')
      },
    }),
    async (c) => {
      // Cloudflare turns "id" into W/"id" when it compresses a response, so either can come back.
      const editing = c.req.header('if-match')?.match(/"(.+)"/)?.[1] ?? null
      const { itemId } = c.req.valid('param')
      const text = await c.req.arrayBuffer()
      const version = await saveText(c.var.db, c.env.FILES, c.var.user.id, itemId, editing, text)
      return c.body(null, 204, { etag: `"${version}"` })
    },
  )
  .get(
    '/items/:itemId/page',
    doc({
      id: 'getPage',
      summary: 'An HTML file as a sandboxed page that runs its scripts',
      tag: 'files',
      responses: { 200: binary('The page'), 304: empty('Not modified') },
      errors: [404],
    }),
    input('param', ItemParams),
    async (c) => {
      const file = await findFile(c.var.db, c.var.user.id, c.req.valid('param').itemId)
      return servePage(c.env.FILES, file, { ifNoneMatch: c.req.header('if-none-match') })
    },
  )
