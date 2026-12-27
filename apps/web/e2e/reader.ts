import { strict as assert } from 'node:assert'
import type { Page } from 'playwright'
import { epub, pdfs } from './files'

type Pick = (name: string, mimeType: string, buffer: Buffer) => Promise<void>

/** Opens the scan where the text recognition can't be downloaded at first. */
async function withoutEngine(page: Page, unlock: (page: Page) => Promise<void>) {
  const { context, browser } = { context: page.context(), browser: page.context().browser()! }
  const other = await browser.newContext({ storageState: await context.storageState(), serviceWorkers: 'block' })
  // The engine itself loads, but not what it knows about Turkish.
  await other.route('**/tesseract/tur*', route => route.abort())
  const there = await other.newPage()
  await there.goto(page.url())
  await unlock(there)
  await there.locator('.page canvas').waitFor()
  await there.getByRole('button', { name: 'More', exact: true }).click()
  await there.getByRole('menuitem', { name: 'Search', exact: true }).click()
  await there.getByRole('searchbox').fill('şemsiye')
  await there.getByText('matches may be missing').waitFor()
  assert.equal(await there.getByText('No matches').count(), 0)
  await there.keyboard.press('Escape')
  await other.unroute('**/tesseract/tur*')
  await there.keyboard.press('ArrowRight')
  await there.locator('.page[data-page-number="2"] .textLayer').getByText('pencere').waitFor()
  await other.close()
}

/** Reads a PDF, a scan and a book. Ends offline. */
export async function readFiles(page: Page, pick: Pick, unlock: (page?: Page) => Promise<void>) {
  const files = await pdfs(page.context().browser()!)
  const more = async (item: string) => {
    await page.getByRole('button', { name: 'More', exact: true }).click()
    await page.getByRole('menuitem', { name: item, exact: true }).click()
    // Keys go to the menu until it's gone.
    await page.getByRole('menu').waitFor({ state: 'detached' })
  }
  const at = (place: string | RegExp) => page.locator('.reader-place').filter({ hasText: place }).waitFor({ state: 'attached' })
  const find = async (text: string) => {
    await more('Search')
    await page.getByRole('searchbox').fill(text)
    await page.locator('.reader-panel li button').first().click()
  }
  const textOf = (number: number) => page.locator(`.page[data-page-number="${number}"] .textLayer`)

  await pick('Text.pdf', 'application/pdf', files.text)
  await textOf(1).getByText('kelebek').waitFor()
  await page.keyboard.press('ArrowRight')
  await at('2 / 6')
  // Finds it without the Turkish letters too.
  await find('GOKYUZU')
  await at('5 / 6')
  await page.keyboard.press('Escape')
  await page.keyboard.press('ArrowRight')
  await at('6 / 6')
  await page.keyboard.press('ArrowLeft')
  await at('5 / 6')
  await more('Focus')
  await page.getByRole('complementary').waitFor({ state: 'detached' })
  await page.keyboard.press('Escape')
  await page.getByRole('complementary').waitFor()
  // The place is kept once the page stays the same for a moment.
  await page.waitForTimeout(1000)
  await page.reload()
  await unlock()
  await at('5 / 6')

  // The next page of a scan doesn't wait for the text of this one.
  await pick('Scan.pdf', 'application/pdf', files.scan)
  await page.locator('.pdf[data-reading]').waitFor()
  await page.keyboard.press('ArrowRight')
  await page.locator('.page[data-page-number="2"] canvas').waitFor()
  await at('2 / 6')
  assert.equal(await textOf(2).getByText('pencere').count(), 0)
  await textOf(2).getByText('pencere').waitFor()

  await withoutEngine(page, unlock)

  await pick('Broken.pdf', 'application/pdf', files.text.subarray(0, 300))
  await page.getByText('Couldn’t open this file').waitFor()

  await pick('Book.epub', 'application/epub+zip', epub())
  await page.locator('.reader[aria-busy=false] .book').waitFor()
  await at(/^[1-9]%/)
  await page.keyboard.press('ArrowRight')
  await at(/^1\d%/)
  await find('isikli kelebek')
  await at(/[4-7]\d%/)
  await page.keyboard.press('Escape')
  assert.equal(await page.evaluate(() => 'hacked' in window), false)
  const chapter = page.frames().find(frame => frame.url().startsWith('blob:'))!
  assert.equal(await chapter.locator('iframe[src], meta[http-equiv]').count(), 0)
  // A link in a picture goes to its chapter.
  await chapter.locator('svg a').dispatchEvent('click')
  await at(/^(6[6-9]|7\d)%/)

  // Leaves the book again before it's open.
  for (const wait of [0, 20, 60, 150]) {
    await page.getByRole('link', { name: 'Text.pdf', exact: true }).click()
    await at('5 / 6')
    await page.getByRole('link', { name: 'Book.epub', exact: true }).click()
    await page.waitForTimeout(wait)
  }
  await page.locator('.reader[aria-busy=false] .book').waitFor()
  await find('isikli kelebek')
  await at(/[4-7]\d%/)
  await page.keyboard.press('Escape')

  // Scans can still be read offline.
  await page.waitForTimeout(1000)
  await page.context().setOffline(true)
  await page.reload()
  await unlock()
  await at(/[4-7]\d%/)
  await page.getByRole('link', { name: 'Scan.pdf', exact: true }).click()
  await at('2 / 6')
  await find('şemsiye')
  await at('6 / 6')
  await textOf(6).getByText('şemsiye').waitFor()
  console.log('Passed reading a PDF, a scan and a book')
}
