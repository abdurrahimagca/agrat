// The two things every route is built from: input() validates the request, doc() describes the route for OpenAPI.
import { describeRoute, resolver, validator } from 'hono-openapi'
import type { StandardSchemaV1 } from '@standard-schema/spec'
import { Problem, type ErrorCode } from './schemas'

const invalidCodes = {
  json: 'invalid_body',
  query: 'invalid_query',
  param: 'invalid_path',
} satisfies Record<string, ErrorCode>

/** Validates one part of the request. Handlers read the result with c.req.valid(target). */
export const input = <Target extends keyof typeof invalidCodes, Schema extends StandardSchemaV1>(
  target: Target,
  schema: Schema,
) =>
  validator(target, schema, (result, c) => {
    if (result.success) return
    const issues = result.error.map((issue) => ({ path: pathOf(issue), message: issue.message }))
    return c.json({ error: invalidCodes[target], issues }, 400)
  })

/** Where in the input an issue is, such as "tags.0.name". */
const pathOf = (issue: StandardSchemaV1.Issue) =>
  (issue.path ?? []).map((part) => String(typeof part === 'object' ? part.key : part)).join('.')

type DocResponse = {
  description: string
  content?: Record<string, { schema: ReturnType<typeof resolver> | { type: 'string'; format: 'binary' } }>
}

/** A JSON response, for doc(). */
export const json = (schema: StandardSchemaV1, description: string): DocResponse => ({
  description,
  content: { 'application/json': { schema: resolver(schema) } },
})

const bytes = { 'application/octet-stream': { schema: { type: 'string', format: 'binary' } } } as const

/** A response with the bytes of a file, for doc(). */
export const binary = (description: string): DocResponse => ({ description, content: bytes })

/** A response without a body, for doc(). */
export const empty = (description: string): DocResponse => ({ description })

const notSignedIn = json(Problem, 'Not signed in')
const errorResponses = {
  404: json(Problem, 'Not found, or not yours'),
  409: json(Problem, 'Conflicts with the current state'),
  412: json(Problem, 'Someone saved another version first'),
  413: json(Problem, 'Too large'),
  416: json(Problem, 'The range is outside the file'),
}

/** Describes a route for OpenAPI. input() adds the request schemas, and the generator adds the 400 response. */
export const doc = (route: {
  /** Becomes the method name in generated clients. */
  id: string
  summary: string
  tag: string
  /** Set when the request body is raw bytes. JSON bodies come from input(). */
  bytesIn?: boolean
  responses: Record<number, DocResponse>
  /** Which errors it can answer with, besides 400 and 401. */
  errors?: (keyof typeof errorResponses)[]
}) => {
  const errors = (route.errors ?? []).map((status) => [status, errorResponses[status]])
  return describeRoute({
    operationId: route.id,
    summary: route.summary,
    tags: [route.tag],
    ...(route.bytesIn && { requestBody: { required: true, content: bytes } }),
    responses: { ...route.responses, 401: notSignedIn, ...Object.fromEntries(errors) },
  })
}
