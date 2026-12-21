import { expect, test } from 'vitest'
import { getTableConfig, SQLiteTable } from 'drizzle-orm/sqlite-core'
import * as schema from '../db/schema'
import { env } from './client'

const tables = Object.values(schema).filter((t) => t instanceof SQLiteTable) as SQLiteTable[]

// The baseline 0001_init.sql was written by hand. This checks that it plus the generated migrations
// produce the tables db/schema.ts describes.
test('schema.ts matches the migrations', async () => {
  const db = env.DB
  const { results: live } = await db
    .prepare(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'
        AND name NOT LIKE '_cf_%' AND name NOT LIKE 'd1_%' AND name NOT LIKE 'item_text%'`,
    )
    .all<{ name: string }>()
  expect(tables.map((t) => getTableConfig(t).name).sort()).toEqual(live.map((t) => t.name).sort())

  for (const table of tables) {
    const config = getTableConfig(table)
    const { results: columns } = await db
      .prepare(`SELECT name, type, "notnull", pk FROM pragma_table_info(?)`)
      .bind(config.name)
      .all<{ name: string; type: string; notnull: number; pk: number }>()
    const fromSql = columns.map((c) => ({
      table: config.name,
      name: c.name,
      type: c.type,
      notNull: !!c.notnull || c.pk > 0,
    }))
    const fromSchema = config.columns.map((c) => ({
      table: config.name,
      name: c.name,
      type: c.getSQLType().toUpperCase(),
      notNull: c.notNull || c.primary || config.primaryKeys.some((k) => k.columns.includes(c)),
    }))
    expect(fromSchema.sort((a, b) => a.name.localeCompare(b.name))).toEqual(
      fromSql.sort((a, b) => a.name.localeCompare(b.name)),
    )
  }
})
