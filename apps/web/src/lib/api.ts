import { hc, type ClientResponse, type parseResponse } from 'hono/client'
import type { AppType } from '@agrat/worker/api'

export type {
  Anchor,
  AnnotationRow,
  Backlink,
  CitedItem,
  CollectionRow,
  Item,
  PendingFile,
  SearchHit,
  ShareRow,
  Space,
  Token,
} from '@agrat/worker/api'

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code)
  }
}

/** Typed routes, e.g. `api.items[':id'].note.$get({ param: { id } })`. Unwrap the response with `call`. */
export const api = hc<AppType>(location.origin).api

type Ok<R extends ClientResponse<any>> = Awaited<ReturnType<typeof parseResponse<R>>>

/** Resolves to the success body, or throws ApiError with the server's error code. */
export async function call<R extends ClientResponse<any>>(request: R | Promise<R>): Promise<Ok<R>> {
  const res = await request
  const text = await res.text()
  let body: unknown
  try {
    body = text ? JSON.parse(text) : undefined
  } catch {
    body = text
  }
  if (!res.ok) {
    const code = (body as { error?: unknown } | undefined)?.error
    throw new ApiError(res.status, typeof code === 'string' ? code : 'request_failed')
  }
  return body as Ok<R>
}

/** Any pending typed request, for helpers that take one and unwrap it with `call`. */
export type ApiRequest = Promise<ClientResponse<unknown>>

export type User = Ok<Awaited<ReturnType<typeof api.me.$get>>>['user']

/** URL of an item's bytes, for readers and viewers that stream or fetch them directly. */
export function contentUrl(id: string, version?: string | null) {
  return api.items[':id'].content.$url({ param: { id }, query: version ? { version } : {} }).href
}
