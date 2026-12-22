// The database, written once. `bun run db:generate` turns changes here into SQL migrations in ../migrations,
// and API schemas are derived from these tables with drizzle-zod.
// Keys use the column names so rows pass straight through to API responses.
// The item_text FTS5 table can't be described here. It lives in 0001_init.sql and search queries it with raw SQL.
import { sql } from 'drizzle-orm'
import {
  check,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  unique,
  type AnySQLiteColumn,
  type SQLiteColumn,
} from 'drizzle-orm/sqlite-core'

/** CHECK (column IN (...)), so the database enforces the same values as the column's enum type. */
const oneOf = (column: SQLiteColumn, values: readonly string[]) =>
  check(
    `${column.name}_check`,
    sql`${sql.identifier(column.name)} IN (${sql.raw(values.map((v) => `'${v}'`).join(', '))})`,
  )

export const areas = ['inbox', 'library'] as const
export const itemKinds = ['folder', 'file', 'note'] as const
export const collectionKinds = ['shelf', 'view'] as const
export const shareTargets = ['item', 'collection'] as const
export const shareModes = ['public', 'password'] as const
export const annotationKinds = ['highlight', 'ink', 'comment', 'image'] as const
export const annotationStatuses = ['open', 'resolved'] as const

export const users = sqliteTable('users', {
  id: text().primaryKey(),
  email: text().notNull().unique(),
  name: text(),
  bytes_used: integer().notNull().default(0),
  created_at: integer().notNull(),
  deleted_at: integer(),
})

export const identities = sqliteTable(
  'identities',
  {
    id: text().primaryKey(),
    user_id: text()
      .notNull()
      .references(() => users.id),
    provider: text().notNull(),
    subject: text().notNull(),
    email: text(),
    email_verified: integer({ mode: 'boolean' }).notNull().default(false),
    created_at: integer().notNull(),
    last_used_at: integer(),
  },
  (t) => [unique().on(t.provider, t.subject), index('identities_user').on(t.user_id)],
)

export const apiTokens = sqliteTable(
  'api_tokens',
  {
    id: text().primaryKey(),
    user_id: text()
      .notNull()
      .references(() => users.id),
    name: text().notNull(),
    token_hash: text().notNull().unique(),
    scopes: text().notNull(),
    created_at: integer().notNull(),
    last_used_at: integer(),
    expires_at: integer(),
    revoked_at: integer(),
  },
  (t) => [index('api_tokens_user').on(t.user_id)],
)

export const spaces = sqliteTable(
  'spaces',
  {
    id: text().primaryKey(),
    user_id: text()
      .notNull()
      .references(() => users.id),
    name: text().notNull(),
    position: integer().notNull(),
    created_at: integer().notNull(),
  },
  (t) => [index('spaces_user').on(t.user_id, t.position)],
)

export const items = sqliteTable(
  'items',
  {
    id: text().primaryKey(),
    user_id: text()
      .notNull()
      .references(() => users.id),
    space_id: text()
      .notNull()
      .references(() => spaces.id),
    parent_id: text().references((): AnySQLiteColumn => items.id),
    area: text({ enum: areas }).notNull(),
    kind: text({ enum: itemKinds }).notNull(),
    format: text(),
    name: text().notNull(),
    mime: text(),
    current_version_id: text(),
    expires_at: integer(),
    created_at: integer().notNull(),
    updated_at: integer().notNull(),
    deleted_at: integer(),
  },
  (t) => [index('items_space').on(t.user_id, t.space_id, t.parent_id), oneOf(t.area, areas), oneOf(t.kind, itemKinds)],
)

export const itemVersions = sqliteTable(
  'item_versions',
  {
    id: text().primaryKey(),
    item_id: text()
      .notNull()
      .references(() => items.id),
    r2_key: text().notNull(),
    size: integer().notNull(),
    sha256: text().notNull(),
    created_at: integer().notNull(),
  },
  (t) => [index('item_versions_item').on(t.item_id, t.created_at)],
)

/** Uploads in progress. When one finishes, its row becomes an item and its first version, with the ids it has here. */
export const uploads = sqliteTable(
  'uploads',
  {
    id: text().primaryKey(),
    version_id: text().notNull(),
    r2_upload_id: text().notNull(),
    user_id: text()
      .notNull()
      .references(() => users.id),
    space_id: text()
      .notNull()
      .references(() => spaces.id),
    parent_id: text().references(() => items.id),
    area: text({ enum: areas }).notNull(),
    name: text().notNull(),
    size: integer().notNull(),
    created_at: integer().notNull(),
  },
  (t) => [index('uploads_user').on(t.user_id, t.created_at), oneOf(t.area, areas)],
)

export const collections = sqliteTable(
  'collections',
  {
    id: text().primaryKey(),
    user_id: text()
      .notNull()
      .references(() => users.id),
    space_id: text()
      .notNull()
      .references(() => spaces.id),
    parent_id: text().references((): AnySQLiteColumn => collections.id),
    kind: text({ enum: collectionKinds }).notNull(),
    name: text().notNull(),
    query: text(),
    created_at: integer().notNull(),
  },
  (t) => [index('collections_space').on(t.user_id, t.space_id), oneOf(t.kind, collectionKinds)],
)

export const collectionItems = sqliteTable(
  'collection_items',
  {
    collection_id: text()
      .notNull()
      .references(() => collections.id),
    item_id: text()
      .notNull()
      .references(() => items.id),
    position: integer().notNull(),
  },
  (t) => [primaryKey({ columns: [t.collection_id, t.item_id] })],
)

export const shares = sqliteTable(
  'shares',
  {
    id: text().primaryKey(),
    user_id: text()
      .notNull()
      .references(() => users.id),
    slug: text().notNull().unique(),
    target_kind: text({ enum: shareTargets }).notNull(),
    target_id: text().notNull(),
    target_anchor: text(),
    mode: text({ enum: shareModes }).notNull(),
    password_hash: text(),
    show_annotations: integer({ mode: 'boolean' }).notNull().default(true),
    allow_download: integer({ mode: 'boolean' }).notNull().default(false),
    allow_comments: integer({ mode: 'boolean' }).notNull().default(false),
    expires_at: integer(),
    revoked_at: integer(),
    created_at: integer().notNull(),
  },
  (t) => [index('shares_user').on(t.user_id), oneOf(t.target_kind, shareTargets), oneOf(t.mode, shareModes)],
)

export const guests = sqliteTable(
  'guests',
  {
    id: text().primaryKey(),
    share_id: text()
      .notNull()
      .references(() => shares.id),
    display_name: text().notNull(),
    blocked_at: integer(),
    created_at: integer().notNull(),
  },
  (t) => [index('guests_share').on(t.share_id)],
)

export const annotations = sqliteTable(
  'annotations',
  {
    id: text().primaryKey(),
    user_id: text()
      .notNull()
      .references(() => users.id),
    item_id: text()
      .notNull()
      .references(() => items.id),
    kind: text({ enum: annotationKinds }).notNull(),
    anchor: text().notNull(),
    body: text(),
    color: text(),
    parent_id: text().references((): AnySQLiteColumn => annotations.id),
    author_guest_id: text().references(() => guests.id),
    status: text({ enum: annotationStatuses }).notNull().default('open'),
    orphaned_at: integer(),
    created_at: integer().notNull(),
    updated_at: integer().notNull(),
    deleted_at: integer(),
  },
  (t) => [
    index('annotations_item').on(t.user_id, t.item_id),
    oneOf(t.kind, annotationKinds),
    oneOf(t.status, annotationStatuses),
  ],
)

export const links = sqliteTable(
  'links',
  {
    id: text().primaryKey(),
    user_id: text()
      .notNull()
      .references(() => users.id),
    from_item_id: text()
      .notNull()
      .references(() => items.id),
    from_anchor: text(),
    to_item_id: text()
      .notNull()
      .references(() => items.id),
    to_anchor: text(),
    created_at: integer().notNull(),
  },
  (t) => [index('links_from').on(t.user_id, t.from_item_id), index('links_to').on(t.user_id, t.to_item_id)],
)
