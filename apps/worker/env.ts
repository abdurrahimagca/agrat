import type { User } from './account/schemas'
import type { Database } from './db'

/** What wrangler.jsonc and .dev.vars give the Worker. */
export type Env = {
  DB: D1Database
  FILES: R2Bucket
  ASSETS: Fetcher
  ACCESS_TEAM_DOMAIN: string
  ACCESS_AUD: string
  /** Only set in .dev.vars, never in wrangler vars. */
  ENVIRONMENT?: string
  DEV_USER_EMAIL?: string
}

/** Handlers read bindings from c.env, and the signed-in user and database from c.var. */
export type AppContext = { Bindings: Env; Variables: { user: User; db: Database } }
