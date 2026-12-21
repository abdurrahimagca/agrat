import type { z } from 'zod'
import type { Database } from './db'
import type { User as UserSchema } from './account/schemas'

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

export type User = z.output<typeof UserSchema>

export type AppContext = { Bindings: Env; Variables: { user: User; db: Database } }
