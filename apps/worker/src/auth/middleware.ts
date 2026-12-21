import type { MiddlewareHandler } from 'hono'
import type { AppContext } from '../env'
import { database } from '../db'
import { findOrCreateUser, type Identity } from '../domain/users'
import { accessConfig, verifyAccessJwt } from './access'

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1'])

/** Resolves the signed-in user or answers 401. Every /api route goes through this. */
export const requireUser: MiddlewareHandler<AppContext> = async (c, next) => {
  const env = c.env
  let ident: Identity

  const isLocalDev =
    env.ENVIRONMENT === 'development' && !!env.DEV_USER_EMAIL && LOCAL_HOSTS.has(new URL(c.req.url).hostname)

  if (isLocalDev) {
    const email = env.DEV_USER_EMAIL!.toLowerCase()
    ident = { provider: 'dev', subject: email, email, emailVerified: true }
  } else {
    if (!env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD) return c.json({ error: 'auth_not_configured' }, 500)
    const token = c.req.header('cf-access-jwt-assertion')
    if (!token) return c.json({ error: 'unauthorized' }, 401)
    let access
    try {
      access = await verifyAccessJwt(token, accessConfig(env.ACCESS_TEAM_DOMAIN, env.ACCESS_AUD))
    } catch {
      return c.json({ error: 'unauthorized' }, 401)
    }
    // Service tokens only get through the door; the user comes from an API token (CLI feature).
    if (access.type === 'service') return c.json({ error: 'api_token_required' }, 401)
    ident = { provider: 'cf_access', subject: access.subject, email: access.email, emailVerified: true }
  }

  const db = database(env.DB)
  c.set('db', db)
  c.set('user', await findOrCreateUser(db, ident))
  await next()
}
