/** Rows the API returns. Each one matches the columns its query selects. */

export type Space = { id: string; name: string; position: number }

export type Item = {
  id: string
  parent_id: string | null
  area: 'inbox' | 'library'
  kind: 'folder' | 'file' | 'note'
  format: string | null
  name: string
  updated_at: number
}

export type CitedItem = Item & { space_id: string; current_version_id: string | null }

export type Backlink = { id: string; name: string; line: number | null }

export type CollectionRow = {
  id: string
  name: string
  item_id: string | null
  item_name: string | null
  space_id: string | null
}

export type SearchHit = {
  id: string
  name: string
  space_id: string
  locator: string | null
  snippet: string
}

export type PendingFile = { id: string; format: string | null; name: string; version: string }

export type Token = {
  id: string
  name: string
  created_at: number
  last_used_at: number | null
  expires_at: number | null
}

export type ShareRow = {
  id: string
  slug: string
  mode: 'public' | 'password'
  expires_at: number | null
  name: string
}

export type AnnotationRow = {
  id: string
  kind: 'comment' | 'highlight' | 'ink'
  anchor: string
  body: string | null
  color: string | null
  status: 'open' | 'resolved'
  orphaned_at: number | null
  created_at: number
  updated_at: number
  guest_name: string | null
}
