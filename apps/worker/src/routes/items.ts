import { Hono } from 'hono'
import type { AppContext } from '../env'
import { doc, input, json } from '../http'
import { createItem } from '../domain/items'
import { Created, NewItem } from '../schemas'

export const items = new Hono<AppContext>()
  .post(
    '/items',
    doc({
      id: 'createItem',
      summary: 'Create a folder or a note',
      tag: 'items',
      responses: { 201: json(Created, 'The new item') },
      errors: [404],
    }),
    input('json', NewItem),
    async (c) => c.json(await createItem(c.var.db, c.var.user.id, c.req.valid('json')), 201),
  )
