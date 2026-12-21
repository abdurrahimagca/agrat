import { Hono } from 'hono'
import type { AppContext } from '../env'
import { doc, input, json } from '../lib/http'
import { Created } from '../lib/schemas'
import { NewSpace } from './schemas'
import { createSpace } from './service'

export const spaces = new Hono<AppContext>().post(
  '/spaces',
  doc({
    id: 'createSpace',
    summary: 'Create a space',
    tag: 'spaces',
    responses: { 201: json(Created, 'The new space') },
  }),
  input('json', NewSpace),
  async (c) => c.json(await createSpace(c.var.db, c.var.user.id, c.req.valid('json').name), 201),
)
