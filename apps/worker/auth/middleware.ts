import type { Context, MiddlewareHandler } from 'hono'
import { database } from '../db'
import type { AppContext } from '../env'
import { Failure } from '../lib/errors'
import { accessKeys, verifyAccessJwt } from './access'
import { findOrCreateUser, type Identity } from './users'

const LOCAL_HOSTS = ['localhost', '127.0.0.1']

/** Finds out who is signed in, or answers 401. Every /api route goes through this. */
export const requireUser: MiddlewareHandler<AppContext> = async (c, next) => {
  const identity = isLocalDev(c) ? devIdentity(c) : await accessIdentity(c)
  const db = database(c.env.DB)
  c.set('db', db)
  c.set('user', await findOrCreateUser(db, identity))
  await next()
}

/** ENVIRONMENT is only set in .dev.vars. The hostname check is a second lock in case it ever gets deployed. */
function isLocalDev(c: Context<AppContext>) {
  return c.env.ENVIRONMENT === 'development' && LOCAL_HOSTS.includes(new URL(c.req.url).hostname)
}

/** Local development has no Cloudflare Access, so everyone is DEV_USER_EMAIL. */
function devIdentity(c: Context<AppContext>): Identity {
  if (!c.env.DEV_USER_EMAIL) throw new Failure(500, 'auth_not_configured')
  const email = c.env.DEV_USER_EMAIL.toLowerCase()
  return { provider: 'dev', subject: email, email, emailVerified: true }
}

/** The person Cloudflare Access signed in. */
async function accessIdentity(c: Context<AppContext>): Promise<Identity> {
  const { ACCESS_TEAM_DOMAIN: teamDomain, ACCESS_AUD: aud } = c.env
  if (!teamDomain || !aud) throw new Failure(500, 'auth_not_configured')

  const token = c.req.header('cf-access-jwt-assertion')
  if (!token) throw new Failure(401, 'unauthorized')

  // If the keys can't be fetched, that's our problem and a 500. Only a bad token is a 401.
  const keys = await accessKeys(teamDomain)
  const access = await verifyAccessJwt(token, { teamDomain, aud, keys }).catch(() => {
    throw new Failure(401, 'unauthorized')
  })

  // Service tokens only get through the door. The user will come from an API token (CLI feature).
  if (access.type === 'service') throw new Failure(401, 'api_token_required')
  return { provider: 'cf_access', subject: access.subject, email: access.email, emailVerified: true }
}
