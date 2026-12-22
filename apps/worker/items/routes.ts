import { Hono } from 'hono'
import type { AppContext } from '../env'
import { doc, empty, input, json } from '../lib/http'
import { Created } from '../lib/schemas'
import { SpaceParams } from '../spaces/schemas'
import { ItemList, ItemParams, NewItem, ReadingPosition } from './schemas'
import { createItem, listItems, savePosition } from './service'

export const items = new Hono<AppContext>()
  .get(
    '/spaces/:spaceId/items',
    doc({
      id: 'listItems',
      summary: 'Every live item in a space, folders first',
      tag: 'items',
      responses: { 200: json(ItemList, 'Empty if the space is not yours') },
    }),
    input('param', SpaceParams),
    async (c) => c.json(await listItems(c.var.db, c.var.user.id, c.req.valid('param').spaceId), 200),
  )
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
  .put(
    '/items/:itemId/position',
    doc({
      id: 'savePosition',
      summary: 'Remember where the user stopped reading',
      tag: 'items',
      responses: { 204: empty('Saved') },
      errors: [404],
    }),
    input('param', ItemParams),
    input('json', ReadingPosition),
    async (c) => {
      await savePosition(c.var.db, c.var.user.id, c.req.valid('param').itemId, c.req.valid('json'))
      return c.body(null, 204)
    },
  )
