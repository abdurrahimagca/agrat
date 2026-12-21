import { defineConfig } from 'drizzle-kit'

// db/schema.ts is the source of truth. `bun run db:generate` writes the next migration into migrations/,
// and wrangler applies it like any other. 0001_init.sql predates this and is recorded as the baseline.
export default defineConfig({
  dialect: 'sqlite',
  schema: './db/schema.ts',
  out: process.env.DRIZZLE_OUT ?? './migrations',
  migrations: { prefix: 'timestamp' },
})
