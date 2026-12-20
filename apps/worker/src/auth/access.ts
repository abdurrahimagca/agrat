import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose'

export type AccessIdentity =
  | { type: 'user'; subject: string; email: string }
  | { type: 'service'; clientId: string }

export type AccessConfig = { teamDomain: string; aud: string; keys: JWTVerifyGetKey }

// Cached per isolate. jose refreshes keys when Cloudflare rotates them.
const jwksByTeam = new Map<string, JWTVerifyGetKey>()

export function accessConfig(teamDomain: string, aud: string): AccessConfig {
  let keys = jwksByTeam.get(teamDomain)
  if (!keys) {
    keys = createRemoteJWKSet(new URL(`https://${teamDomain}/cdn-cgi/access/certs`))
    jwksByTeam.set(teamDomain, keys)
  }
  return { teamDomain, aud, keys }
}

/** Verifies a Cf-Access-Jwt-Assertion token. Throws if it is invalid. */
export async function verifyAccessJwt(token: string, cfg: AccessConfig): Promise<AccessIdentity> {
  const { payload } = await jwtVerify(token, cfg.keys, {
    issuer: `https://${cfg.teamDomain}`,
    audience: cfg.aud,
    algorithms: ['RS256'],
  })
  if (typeof payload.email === 'string' && payload.email && payload.sub) {
    return { type: 'user', subject: payload.sub, email: payload.email.toLowerCase() }
  }
  if (typeof payload.common_name === 'string' && payload.common_name) {
    return { type: 'service', clientId: payload.common_name }
  }
  throw new Error('access token has no user or service identity')
}
