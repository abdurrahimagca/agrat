import type { ErrorHandler } from 'hono'
import { HTTPException } from 'hono/http-exception'
import type { ContentfulStatusCode } from 'hono/utils/http-status'
import type { ErrorCode } from './schemas'

/** An error the client can act on. Services throw it, and onError turns it into the response. */
export class Failure extends Error {
  constructor(
    readonly status: ContentfulStatusCode,
    readonly code: ErrorCode,
  ) {
    super(code)
  }
}

const problem = (code: ErrorCode) => ({ error: code })

export const onError: ErrorHandler = (err, c) => {
  if (err instanceof Failure) return c.json(problem(err.code), err.status)

  // Hono throws these itself, for example when a JSON body doesn't parse.
  if (err instanceof HTTPException && err.status < 500)
    return c.json(problem(err.status === 400 ? 'invalid_body' : 'request_failed'), err.status)

  console.error(err)
  return c.json(problem('internal'), 500)
}
