export type Space = { id: string; name: string; position: number }
export type User = { id: string; email: string; name: string | null }
export type Item = {
  id: string
  parent_id: string | null
  area: 'inbox' | 'library'
  kind: 'folder' | 'file' | 'note'
  format: string | null
  name: string
  updated_at: number
}

export class ApiError extends Error {
  constructor(public status: number, public code: string) {
    super(code)
  }
}

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: { 'content-type': 'application/json', ...init?.headers },
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(res.status, body.error ?? 'request_failed')
  return body as T
}

export const api = {
  me: () => request<{ user: User; spaces: Space[] }>('/me'),
  items: (spaceId: string) => request<{ items: Item[] }>(`/spaces/${spaceId}/items`),
  createSpace: (name: string) => request<{ id: string }>('/spaces', { method: 'POST', body: JSON.stringify({ name }) }),
  createItem: (input: { space_id: string; parent_id: string | null; area: Item['area']; kind: 'folder' | 'note'; name: string }) =>
    request<{ id: string }>('/items', { method: 'POST', body: JSON.stringify(input) }),
}
