import { Hono } from 'hono'
import type { z } from 'zod'
import type { AppContext } from './env'
import { requireUser } from './auth/middleware'
import { onError } from './lib/http'
import { openapi } from './lib/openapi'
import { account } from './account/routes'
import { spaces } from './spaces/routes'
import { items } from './items/routes'
import type { User as UserSchema } from './account/schemas'
import type { Space as SpaceSchema } from './spaces/schemas'
import type { Item as ItemSchema } from './items/schemas'

/** Every /api route, one Hono app per feature. The typed web client and the OpenAPI spec are both built from this. */
export const api = new Hono<AppContext>().route('/', account).route('/', spaces).route('/', items)
export type AppType = typeof routes

const routes = new Hono<AppContext>()
  .use('/api/*', requireUser)
  .get('/api/openapi.json', async (c) => c.json(await openapi(api)))
  .route('/api', api)

const app = new Hono<AppContext>().route('/', routes)
app.notFound((c) => c.json({ error: 'not_found' }, 404))
app.onError(onError)

export default app

export type User = z.output<typeof UserSchema>
export type Space = z.output<typeof SpaceSchema>
export type Item = z.output<typeof ItemSchema>
