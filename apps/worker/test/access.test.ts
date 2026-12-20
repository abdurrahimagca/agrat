import { describe, expect, test } from 'bun:test'
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from 'jose'
import { verifyAccessJwt } from '../src/auth/access'

const team = 'team.cloudflareaccess.com'
const aud = 'aud-tag'

const { publicKey, privateKey } = await generateKeyPair('RS256')
const jwk = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256' }
const cfg = { teamDomain: team, aud, keys: createLocalJWKSet({ keys: [jwk] }) }

const sign = (claims: Record<string, unknown>, opts: { iss?: string; aud?: string; exp?: string; key?: CryptoKey } = {}) =>
  new SignJWT(claims)
    .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
    .setIssuer(opts.iss ?? `https://${team}`)
    .setAudience(opts.aud ?? aud)
    .setIssuedAt()
    .setExpirationTime(opts.exp ?? '5m')
    .sign(opts.key ?? privateKey)

describe('verifyAccessJwt', () => {
  test('accepts a user token and lowercases the email', async () => {
    const t = await sign({ sub: 'sub-1', email: 'Ali@Example.com' })
    expect(await verifyAccessJwt(t, cfg)).toEqual({ type: 'user', subject: 'sub-1', email: 'ali@example.com' })
  })

  test('recognises a service token', async () => {
    const t = await sign({ sub: '', common_name: 'client-id.access' })
    expect(await verifyAccessJwt(t, cfg)).toEqual({ type: 'service', clientId: 'client-id.access' })
  })

  test('rejects the wrong audience', async () => {
    await expect(verifyAccessJwt(await sign({ sub: 's', email: 'a@b.c' }, { aud: 'other' }), cfg)).rejects.toThrow()
  })

  test('rejects the wrong issuer', async () => {
    await expect(verifyAccessJwt(await sign({ sub: 's', email: 'a@b.c' }, { iss: 'https://evil.example' }), cfg)).rejects.toThrow()
  })

  test('rejects an expired token', async () => {
    await expect(verifyAccessJwt(await sign({ sub: 's', email: 'a@b.c' }, { exp: '-1m' }), cfg)).rejects.toThrow()
  })

  test('rejects a token signed by another key', async () => {
    const other = await generateKeyPair('RS256')
    await expect(verifyAccessJwt(await sign({ sub: 's', email: 'a@b.c' }, { key: other.privateKey }), cfg)).rejects.toThrow()
  })

  test('rejects a token with no identity', async () => {
    await expect(verifyAccessJwt(await sign({ sub: 's' }), cfg)).rejects.toThrow()
  })
})
