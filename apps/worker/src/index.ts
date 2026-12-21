import { tokens } from './routes/tokens'
import { shares } from './routes/shares'
import { shared } from './routes/shared'
import { Hono } from 'hono'
import type { AppContext } from './env'
import { requireUser } from './auth/middleware'
import { api } from './routes/api'

const app = new Hono<AppContext>()

app.use('/api/*', requireUser)
app.route('/api/tokens', tokens)
app.route('/share', shared)
app.route('/api/shares', shares)
app.route('/api', api)
app.notFound((c) => c.json({ error: 'not_found' }, 404))
app.onError((err, c) => {
  console.error(err)
  return c.json({ error: 'internal' }, 500)
})

export default app
