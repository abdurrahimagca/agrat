import { strict as assert } from 'node:assert'
import { chromium } from 'playwright'

// Exercise the production bundle and generated health client through Axum.
const browser = await chromium.launch()
try {
  for (const [width, height] of [[1440, 900], [768, 1024], [390, 844], [320, 640]]) {
    const page = await browser.newPage({
      viewport: { width, height },
      colorScheme: width === 768 ? 'light' : 'dark',
    })
    const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
    const checkWidth = async () => {
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    }

    await page.goto(process.env.WEB_URL ?? 'http://127.0.0.1:3000')
    const create = page.getByRole('main').getByRole('button', { name: 'New' })
    await create.click()
    await click('Note')
    await page.getByLabel('Name', { exact: true }).fill('Example')
    await click('Create')
    await page.getByRole('heading', { name: 'Example' }).waitFor()
    if (width >= 900) await click('Close sidebar')
    await click('Open sidebar')
    await click('Tez notları')
    await checkWidth()
    await click('Yunus Emre Divanı, page 21')
    await page.getByRole('heading', { name: 'Bana Seni Gerek Seni' }).waitFor()
    await checkWidth()
    await click('Appearance')
    await click('Black')
    await click('Draw')
    await click('More')
    await page.getByText('Connected', { exact: true }).waitFor()
    await click('Close file')
    await create.waitFor()
    await page.close()
    console.log(`Passed at ${width} × ${height}`)
  }
} finally {
  await browser.close()
}
