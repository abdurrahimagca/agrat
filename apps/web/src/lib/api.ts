// Typed client for the worker's /api routes. Paths, inputs and responses come from the worker's route definitions.
import { hc, type ClientResponse } from 'hono/client'
import type { AppType } from '@agrat/worker/api'

export type { Item, Space, User } from '@agrat/worker/api'

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code)
  }
}

export const api = hc<AppType>(location.origin).api

/** Awaits a request and returns its JSON body, or throws ApiError with the server's error code. */
export async function call<T>(request: Promise<ClientResponse<T>>): Promise<T> {
  const res = await request
  if (res.ok) return res.json() as Promise<T>
  const body = (await res.json().catch(() => ({}))) as { error?: string }
  throw new ApiError(res.status, body.error ?? 'request_failed')
}
