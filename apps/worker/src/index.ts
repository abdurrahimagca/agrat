import { Hono } from 'hono'
import type { AppContext } from './env'
import { requireUser } from './auth/middleware'
import { api } from './routes/api'
import { shared } from './routes/shared'
import { shares } from './routes/shares'
import { tokens } from './routes/tokens'

const routes = new Hono<AppContext>()
  .use('/api/*', requireUser)
  .route('/api/tokens', tokens)
  .route('/api/shares', shares)
  .route('/api', api)

/** The typed API for the web app, CLI and MCP server. Import it from `@agrat/worker/api`. */
export type AppType = typeof routes
export type * from './rows'
export type { Anchor } from './routes/annotations'

const app = new Hono<AppContext>()
app.route('/share', shared)
app.route('/', routes)
app.notFound((c) => c.json({ error: 'not_found' }, 404))
app.onError((err, c) => {
  console.error(err)
  return c.json({ error: 'internal' }, 500)
})

export default app
