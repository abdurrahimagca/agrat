import type { Hono } from 'hono'
import { generateSpecs } from 'hono-openapi'
import type { AppContext } from '../env'

const documentation = {
  info: {
    title: 'agrat API',
    version: '0.1.0',
    description:
      'Every route needs a signed-in user: a Cloudflare Access session on agrat.space, or a local dev user. ' +
      'Errors are JSON with an error code. Invalid input answers 400 with the failing fields in issues.',
  },
  servers: [{ url: 'https://agrat.space/api' }],
}

let cached: Promise<unknown> | undefined
/** The OpenAPI document for the given routes. Generated once per isolate. */
export const openapi = (api: Hono<AppContext, any, any>) =>
  (cached ??= generateSpecs(api, {
    documentation,
    defaultValidationErrorResponse: {
      description: 'Invalid input. issues lists each failing field',
      content: { 'application/json': { schema: { $ref: '#/components/schemas/Problem' } } },
    },
  }).catch((err) => {
    cached = undefined // Try again on the next request instead of caching the failure.
    throw err
  }))
