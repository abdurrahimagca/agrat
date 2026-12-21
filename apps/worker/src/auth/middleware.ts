import { authenticate } from './tokens'
import type { MiddlewareHandler } from 'hono'
import type { AppContext } from '../env'
import { findOrCreateUser } from '../db/users'
import { accessConfig, verifyAccessJwt } from './access'

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1'])

/** Resolves the signed-in user or answers 401. Every /api route goes through this. */
export const requireUser: MiddlewareHandler<AppContext> = async (c, next) => {
  const env = c.env
  const auth = c.req.header('authorization')
  async function useToken(header: string, email?: string) {
    const user = await authenticate(env.DB, header)
    if (!user || (email && user.email.toLowerCase() !== email)) return c.json({ error: 'unauthorized' }, 401)
    c.set('user', user)
    c.set('tokenAuth', true)
    return next()
  }
  let ident: { provider: string; subject: string; email: string; emailVerified: boolean }

  const isLocalDev =
    env.ENVIRONMENT === 'development' && !!env.DEV_USER_EMAIL && LOCAL_HOSTS.has(new URL(c.req.url).hostname)

  if (isLocalDev) {
    if (auth !== undefined) return useToken(auth)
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
    if (auth !== undefined) return useToken(auth, access.type === 'user' ? access.email : undefined)
    if (access.type === 'service') return c.json({ error: 'api_token_required' }, 401)
    ident = { provider: 'cf_access', subject: access.subject, email: access.email, emailVerified: true }
  }

  c.set('user', await findOrCreateUser(env.DB, ident))
  await next()
}
