import { AwsClient } from 'aws4fetch'
import type { Env } from '../env'

const HOUR = 60 * 60

/** A URL that accepts one file with PUT for the next hour. The browser sends the file there, not through the Worker. */
export async function signUploadUrl(env: Env, key: string): Promise<string> {
  const r2 = new AwsClient({
    service: 's3',
    region: 'auto',
    accessKeyId: env.R2_ACCESS_KEY_ID,
    secretAccessKey: env.R2_SECRET_ACCESS_KEY,
  })
  const url = `${env.R2_BUCKET_URL}/${key}?X-Amz-Expires=${HOUR}`
  const signed = await r2.sign(url, { method: 'PUT', aws: { signQuery: true } })
  return signed.url
}
