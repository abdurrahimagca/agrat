// Fails if db/schema.ts has changes with no migration yet. Generates into a scratch copy, so nothing is written here.
import { $ } from 'bun'
import { cp, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'

const scratch = await mkdtemp(join(tmpdir(), 'agrat-migrations-'))
try {
  await cp('migrations', scratch, { recursive: true })
  // drizzle-kit only accepts a relative output path.
  const out = await $`bunx drizzle-kit generate`
    .env({ ...process.env, DRIZZLE_OUT: relative(process.cwd(), scratch) })
    .nothrow()
    .text()
  if (!out.includes('No schema changes')) {
    console.error(out)
    console.error(
      'db/schema.ts has changes without a migration. Run `bun run db:generate --name <change>` and commit it.',
    )
    process.exit(1)
  }
} finally {
  await rm(scratch, { recursive: true, force: true })
}
