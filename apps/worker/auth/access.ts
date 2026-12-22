import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose'
import { z } from 'zod'

// What Cloudflare Access puts in a token. People have an email, service tokens have a common_name.
const UserClaims = z
  .object({ sub: z.string().min(1), email: z.string().min(1).toLowerCase() })
  .transform(({ sub, email }) => ({ type: 'user' as const, subject: sub, email }))

const ServiceClaims = z
  .object({ common_name: z.string().min(1) })
  .transform(({ common_name }) => ({ type: 'service' as const, clientId: common_name }))

const AccessClaims = z.union([UserClaims, ServiceClaims])

export type AccessIdentity = z.output<typeof AccessClaims>
export type AccessConfig = { teamDomain: string; aud: string; keys: JWTVerifyGetKey }

// Kept between requests, so the keys are only fetched when they're missing or 10 minutes old.
let cachedKeys: ReturnType<typeof createRemoteJWKSet> | undefined

/** Cloudflare's public keys, which its tokens are checked against. Throws if they can't be fetched. */
export async function accessKeys(teamDomain: string): Promise<JWTVerifyGetKey> {
  cachedKeys ??= createRemoteJWKSet(new URL(`https://${teamDomain}/cdn-cgi/access/certs`))
  if (!cachedKeys.fresh) await cachedKeys.reload()
  return cachedKeys
}

/** Verifies a Cf-Access-Jwt-Assertion token and returns who it belongs to. Throws if it is invalid. */
export async function verifyAccessJwt(token: string, cfg: AccessConfig): Promise<AccessIdentity> {
  const { payload } = await jwtVerify(token, cfg.keys, {
    issuer: `https://${cfg.teamDomain}`,
    audience: cfg.aud,
    algorithms: ['RS256'],
  })
  return AccessClaims.parse(payload)
}
