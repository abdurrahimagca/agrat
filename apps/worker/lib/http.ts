// Shared pieces for routes: input validation, response documentation and errors.
import type { ErrorHandler, ValidationTargets } from 'hono'
import { HTTPException } from 'hono/http-exception'
import type { ContentfulStatusCode } from 'hono/utils/http-status'
import { describeRoute, resolver, validator } from 'hono-openapi'
import type { StandardSchemaV1 } from '@standard-schema/spec'
import { Problem } from './schemas'

/** A failure the client can act on. Domain functions throw it and the error handler answers with it. */
export class Failure extends Error {
  constructor(
    readonly status: ContentfulStatusCode,
    readonly code: string,
  ) {
    super(code)
  }
}

export const notFound = () => new Failure(404, 'not_found')

const codes: Record<keyof ValidationTargets, string> = {
  json: 'invalid_body',
  form: 'invalid_body',
  query: 'invalid_query',
  param: 'invalid_path',
  header: 'invalid_header',
  cookie: 'invalid_cookie',
}

/** Validates one part of the request. Handlers read the result with c.req.valid(target). */
export const input = <Target extends keyof ValidationTargets, Schema extends StandardSchemaV1>(
  target: Target,
  schema: Schema,
) =>
  validator(target, schema, (result, c) => {
    if (result.success) return
    const issues = result.error.map((i) => ({
      path: (i.path ?? []).map((p) => String(typeof p === 'object' ? p.key : p)).join('.'),
      message: i.message,
    }))
    return c.json({ error: codes[target], issues }, 400)
  })

/** A documented JSON response. */
type Resolved = { schema: ReturnType<typeof resolver> }
export const json = (
  schema: StandardSchemaV1,
  description: string,
): { description: string; content: Record<string, Resolved> } => ({
  description,
  content: { 'application/json': { schema: resolver(schema) } },
})

const problems = {
  401: 'Not signed in',
  404: 'Not found, or not yours',
  409: 'Conflicts with the current state',
} as const

/** Describes a route for the OpenAPI spec. Input schemas are added by input(), and 400 by the generator. */
export const doc = (d: {
  /** Becomes the method name in generated clients. */
  id: string
  summary: string
  tag: string
  responses: Record<number, ReturnType<typeof json>>
  /** Error statuses besides 400 and 401. */
  errors?: Exclude<keyof typeof problems, 401>[]
}) =>
  describeRoute({
    operationId: d.id,
    summary: d.summary,
    tags: [d.tag],
    responses: {
      ...d.responses,
      ...Object.fromEntries([401 as const, ...(d.errors ?? [])].map((s) => [s, json(Problem, problems[s])])),
    },
  })

export const onError: ErrorHandler = (err, c) => {
  if (err instanceof Failure) return c.json({ error: err.code }, err.status)
  // Thrown by Hono itself, for example for a JSON body that doesn't parse.
  if (err instanceof HTTPException && err.status < 500)
    return c.json({ error: err.status === 400 ? 'invalid_body' : 'request_failed' }, err.status)
  console.error(err)
  return c.json({ error: 'internal' }, 500)
}
