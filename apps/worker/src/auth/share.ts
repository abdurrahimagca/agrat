const enc = new TextEncoder()
const bytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
const base64 = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b)))
export const slug = () =>
  base64(crypto.getRandomValues(new Uint8Array(16)).buffer)
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')

export async function passwordHash(
  password: string,
  salt = base64(crypto.getRandomValues(new Uint8Array(16)).buffer),
) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits'])
  const hashed = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: bytes(salt), iterations: 100000 },
    key,
    256,
  )
  return salt + '.' + base64(hashed)
}

const keyFor = (secret: string) =>
  crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ])
export async function sign(secret: string, scope: string, value: string) {
  const message = value + '.' + (Date.now() + 86400000)
  const sig = await crypto.subtle.sign('HMAC', await keyFor(secret), enc.encode(scope + ':' + message))
  return message + '.' + base64(sig)
}

export async function verify(secret: string, scope: string, cookie?: string) {
  if (!cookie || !secret) return null
  const [value, expiry, sig, ...other] = cookie.split('.')
  if (!value || !sig || other.length || !(Number(expiry) > Date.now())) return null
  try {
    return (await crypto.subtle.verify(
      'HMAC',
      await keyFor(secret),
      bytes(sig),
      enc.encode(scope + ':' + value + '.' + expiry),
    ))
      ? value
      : null
  } catch {
    return null
  }
}

export async function limited(db: D1Database, bucket: string, max: number) {
  const minute = Math.floor(Date.now() / 60000)
  const row = await db
    .prepare(
      `INSERT INTO share_limits VALUES (?,?,1)
    ON CONFLICT(bucket) DO UPDATE SET attempts=CASE WHEN window=excluded.window THEN attempts+1 ELSE 1 END,
    window=excluded.window RETURNING attempts`,
    )
    .bind(bucket, minute)
    .first<{ attempts: number }>()
  if (Math.random() < 0.01)
    await db
      .prepare('DELETE FROM share_limits WHERE window<?')
      .bind(minute - 1)
      .run()
  return !row || row.attempts > max
}
