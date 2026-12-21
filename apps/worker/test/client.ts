import { env as bindings } from 'cloudflare:workers'
import { hc } from 'hono/client'
import app, { type AppType } from '../src/index'
import type { Env } from '../src/env'

export const env = bindings as unknown as Env

/** A typed API client signed in as the given email, through the local development sign-in. */
export const as = (email: string) =>
  hc<AppType>('http://localhost', {
    fetch: (input: RequestInfo | URL, init?: RequestInit) =>
      app.fetch(new Request(input, init), { ...env, ENVIRONMENT: 'development', DEV_USER_EMAIL: email }),
  }).api
