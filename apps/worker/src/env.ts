export type Env = {
  DB: D1Database
  FILES: R2Bucket
  ASSETS: Fetcher
  ACCESS_TEAM_DOMAIN: string
  ACCESS_AUD: string
  /** Only set in .dev.vars, never in wrangler vars. */
  ENVIRONMENT?: string
  DEV_USER_EMAIL?: string
  SHARE_SECRET?: string
  TURNSTILE_SITE_KEY?: string
  TURNSTILE_SECRET?: string
}

export type User = {
  id: string
  email: string
  name: string | null
  bytes_used: number
  created_at: number
}

export type AppContext = { Bindings: Env; Variables: { user: User; tokenAuth?: boolean } }
