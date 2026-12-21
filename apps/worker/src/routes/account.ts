import { Hono } from 'hono'
import type { AppContext } from '../env'
import { doc, json } from '../http'
import { getMe } from '../domain/spaces'
import { Me } from '../schemas'

export const account = new Hono<AppContext>().get(
  '/me',
  doc({
    id: 'getMe',
    summary: 'The signed-in user and their spaces',
    tag: 'account',
    responses: { 200: json(Me, 'OK') },
  }),
  async (c) => c.json(await getMe(c.var.db, c.var.user), 200),
)
