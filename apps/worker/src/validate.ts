import type { Env, MiddlewareHandler } from 'hono'
import { z } from 'zod'

type Validated<T extends 'json' | 'query', S extends z.ZodType> = {
  in: { [K in T]: z.input<S> }
  out: { [K in T]: z.output<S> }
}

/**
 * Parses the body as JSON whatever its Content-Type, so requests
 * without the header keep working. Hono's json validator would see `{}`.
 */
export function json<S extends z.ZodType>(schema: S, error = 'invalid_body') {
  const handler: MiddlewareHandler<Env, string, Validated<'json', S>> = async (c, next) => {
    const parsed = schema.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) return c.json({ error }, 400)
    c.req.addValidatedData('json', parsed.data as {})
    await next()
  }
  return handler
}

export function query<S extends z.ZodType>(schema: S, error = 'invalid_query') {
  const handler: MiddlewareHandler<Env, string, Validated<'query', S>> = async (c, next) => {
    const parsed = schema.safeParse(c.req.query())
    if (!parsed.success) return c.json({ error }, 400)
    c.req.addValidatedData('query', parsed.data as {})
    await next()
  }
  return handler
}

/** `?version=` on reads that can return an older version of an item. */
export const versioned = z.object({ version: z.string().optional() })
