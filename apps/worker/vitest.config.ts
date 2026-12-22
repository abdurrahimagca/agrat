import { defineConfig } from 'vitest/config'
import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin'

// Tests run inside workerd with local D1 and R2, migrated from ./migrations.
export default defineConfig(async () => ({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: './wrangler.jsonc' },
      miniflare: {
        bindings: {
          TEST_MIGRATIONS: await readD1Migrations('./migrations'),
          R2_BUCKET_URL: 'https://r2.test/agrat-files',
          R2_ACCESS_KEY_ID: 'test',
          R2_SECRET_ACCESS_KEY: 'test',
        },
      },
    }),
  ],
  test: { setupFiles: ['./test/setup.ts'] },
}))
