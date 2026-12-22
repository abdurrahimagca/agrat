import { Hono } from 'hono'
import type { AppContext } from '../env'
import { binary, doc, empty, input, json } from '../lib/http'
import { Created } from '../lib/schemas'
import { findFile, serveFile } from './content'
import { FileParams, NewUpload, StartedUpload, UploadParams } from './schemas'
import { cancelUpload, completeUpload, startUpload } from './uploads'

export const files = new Hono<AppContext>()
  .post(
    '/uploads',
    doc({
      id: 'startUpload',
      summary: 'Start uploading a file',
      tag: 'files',
      responses: { 201: json(StartedUpload, 'PUT the file to the URL next, then complete it') },
      errors: [404, 413],
    }),
    input('json', NewUpload),
    async (c) => c.json(await startUpload(c.var.db, c.env, c.var.user.id, c.req.valid('json')), 201),
  )
  .post(
    '/uploads/:uploadId/complete',
    doc({
      id: 'completeUpload',
      summary: 'Finish an upload and create the item',
      tag: 'files',
      responses: { 201: json(Created, 'The new item') },
      errors: [404, 409],
    }),
    input('param', UploadParams),
    async (c) => {
      const { uploadId } = c.req.valid('param')
      return c.json(await completeUpload(c.var.db, c.env.FILES, c.var.user.id, uploadId), 201)
    },
  )
  .delete(
    '/uploads/:uploadId',
    doc({
      id: 'cancelUpload',
      summary: 'Cancel an upload',
      tag: 'files',
      responses: { 204: empty('Cancelled') },
      errors: [404],
    }),
    input('param', UploadParams),
    async (c) => {
      await cancelUpload(c.var.db, c.env.FILES, c.var.user.id, c.req.valid('param').uploadId)
      return c.body(null, 204)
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
