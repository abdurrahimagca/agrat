import { Hono } from 'hono'
import type { AppContext } from '../env'
import { doc, input, json } from '../http'
import { createSpace } from '../domain/spaces'
import { listItems } from '../domain/items'
import { Created, ItemList, NewSpace, SpaceParams } from '../schemas'

export const spaces = new Hono<AppContext>()
  .post(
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
  .get(
    '/spaces/:spaceId/items',
    doc({
      id: 'listItems',
      summary: 'Every live item in a space, folders first',
      tag: 'spaces',
      responses: { 200: json(ItemList, 'Empty if the space is not yours') },
    }),
    input('param', SpaceParams),
    async (c) => c.json(await listItems(c.var.db, c.var.user.id, c.req.valid('param').spaceId), 200),
  )
