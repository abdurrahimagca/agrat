import { Hono } from 'hono'
import { account } from './account/routes'
import { requireUser } from './auth/middleware'
import type { AppContext } from './env'
import { files } from './files/routes'
import { items } from './items/routes'
import { onError } from './lib/errors'
import { openapi } from './lib/openapi'
import { spaces } from './spaces/routes'

/** Every feature's routes. The OpenAPI document is generated from this. */
export const api = new Hono<AppContext>().route('/', account).route('/', spaces).route('/', items).route('/', files)

const app = new Hono<AppContext>()
  .use('/api/*', requireUser)
  .get('/api/openapi.json', async (c) => c.json(await openapi(api)))
  .route('/api', api)

app.notFound((c) => c.json({ error: 'not_found' }, 404))
app.onError(onError)

export default app

// What the web client imports.
export type AppType = typeof app
export type { ReaderSettings, Theme } from './account/schemas'
export type { ErrorCode } from './lib/schemas'
export type { Destination, Item, NewItem } from './items/schemas'
export type { Space } from './spaces/schemas'
