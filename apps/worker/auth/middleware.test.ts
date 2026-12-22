import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { SignJWT, exportJWK, generateKeyPair } from 'jose'
import app from '../index'
import { env } from '../test/client'

// The production sign-in: a request to the real domain, with a token signed by "Cloudflare".
const { publicKey, privateKey } = await generateKeyPair('RS256')
const jwk = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256' }

const sign = (claims: Record<string, unknown>) =>
  new SignJWT(claims)
    .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
    .setIssuer(`https://${env.ACCESS_TEAM_DOMAIN}`)
    .setAudience(env.ACCESS_AUD)
    .setExpirationTime('1h')
    .sign(privateKey)

async function getMe(token?: string, overrides = {}) {
  const headers: Record<string, string> = token ? { 'cf-access-jwt-assertion': token } : {}
  const production = { ...env, ENVIRONMENT: undefined, DEV_USER_EMAIL: undefined }
  const res = await app.fetch(new Request('https://agrat.space/api/me', { headers }), { ...production, ...overrides })
  return { status: res.status, body: (await res.json()) as any }
}

const cloudflare = vi.spyOn(globalThis, 'fetch')
beforeEach(() => void cloudflare.mockImplementation(async () => Response.json({ keys: [jwk] })))
afterEach(() => void vi.useRealTimers())

test('a person with a valid token is signed in', async () => {
  const { status, body } = await getMe(await sign({ sub: 'sub-1', email: 'Ali@Example.com' }))
  expect(status).toBe(200)
  expect(body.user.email).toBe('ali@example.com')
})

test('a missing or broken token answers 401', async () => {
  expect(await getMe()).toEqual({ status: 401, body: { error: 'unauthorized' } })
  expect(await getMe('nope')).toEqual({ status: 401, body: { error: 'unauthorized' } })
})

test('a service token needs an API token as well', async () => {
  const token = await sign({ sub: '', common_name: 'client-id.access' })
  expect(await getMe(token)).toEqual({ status: 401, body: { error: 'api_token_required' } })
})

test('failing to fetch the keys is a logged 500, not a 401', async () => {
  const token = await sign({ sub: 'sub-1', email: 'ali@example.com' })
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  cloudflare.mockImplementation(async () => new Response('down', { status: 503 }))
  // Eleven minutes later, any keys fetched by the other tests are too old to use.
  vi.useFakeTimers({ now: Date.now() + 11 * 60 * 1000, toFake: ['Date'] })
  expect(await getMe(token)).toEqual({ status: 500, body: { error: 'internal' } })
  expect(log).toHaveBeenCalledOnce()
})

test('the development sign-in only works on localhost', async () => {
  const dev = { ENVIRONMENT: 'development', DEV_USER_EMAIL: 'dev@example.com' }
  expect((await getMe(undefined, dev)).status).toBe(401)
})
