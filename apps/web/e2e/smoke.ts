import { readFile } from 'node:fs/promises'
import { strict as assert } from 'node:assert'
import { execFileSync } from 'node:child_process'
import { setTimeout } from 'node:timers/promises'
import { hmac } from '@noble/hashes/hmac.js'
import { sha1 } from '@noble/hashes/legacy.js'
import { chromium, type Page } from 'playwright'
import { readFiles } from './reader'

const url = process.env.WEB_URL ?? 'http://127.0.0.1:3000'
const shots = process.env.SCREENSHOTS

const step = () => Math.floor(Date.now() / 30_000)
const nextStep = async () => {
  const current = step()
  while (step() === current) await setTimeout(500)
}

/** What an authenticator app shows for a setup key. */
function totp(setupKey: string) {
  const bits = [...setupKey.replaceAll(' ', '')]
    .map(c => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).join('')
  const secret = Uint8Array.from(bits.match(/.{8}/g)!, byte => parseInt(byte, 2))
  const counter = new Uint8Array(8)
  new DataView(counter.buffer).setBigUint64(0, BigInt(step()))
  const mac = hmac(sha1, secret, counter)
  const number = new DataView(mac.buffer, mac.byteOffset).getUint32(mac[19] & 15) & 0x7fffffff
  return String(number % 1_000_000).padStart(6, '0')
}

const checkWidth = async (page: Page) =>
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))

function tools(page: Page, width: number) {
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  const field = (name: string) => page.getByRole('textbox', { name, exact: true })
  const choose = (name: string) => page.getByRole('menuitem', { name, exact: true }).click()
  // One box per digit. Typing moves along.
  const enterCode = async (code: string) => {
    await field('Authenticator code').click()
    await page.keyboard.press('Home')
    await page.keyboard.type(code)
  }
  // Password fields have no role.
  const secret = (name: string) => page.getByLabel(name, { exact: true })
  const screen = async (title: string) => {
    await page.getByRole('heading', { name: title, exact: true }).waitFor()
    await checkWidth(page)
    if (shots) await page.screenshot({ path: `${shots}/${width}-${title}.png` })
  }
  const alert = (message: string) => page.getByRole('alert').getByText(message, { exact: true }).waitFor()
  const signOut = async () => {
    const open = page.getByRole('button', { name: 'Open sidebar' })
    if (width < 900) await open.click()
    await click('Personal menu')
    if (shots) await page.screenshot({ path: `${shots}/${width}-Personal menu.png` })
    await choose('Sign out')
    await screen('Sign in')
  }
  const home = () => page.getByRole('main').getByRole('button', { name: 'New' }).waitFor()
  return { click, choose, enterCode, field, secret, screen, alert, signOut, home }
}

/** The lines of the open note, like "bullet 1: text", with bold as **text**. */
const lines = (page: Page) => page.locator('.note-text > :not(.page-break)').evaluateAll(all => all.map(line => {
  const { kind, indent, checked } = (line as HTMLElement).dataset
  const copy = line.cloneNode(true) as HTMLElement
  copy.querySelectorAll('.page-break').forEach(gap => gap.remove())
  copy.querySelectorAll('strong').forEach(bold => bold.replaceWith(`**${bold.textContent}**`))
  return [kind, indent, checked && 'done'].filter(Boolean).join(' ') + ': ' + copy.textContent
}))
const plain = async (page: Page) => (await lines(page)).map(line => line.replace(/^text: /, '')).join('\n')
const saved = (page: Page) => page.locator('article.note[aria-busy=false]').waitFor()

/** Edits from elsewhere arrive a moment later. */
async function until<T>(read: () => Promise<T>, expected: T) {
  for (let left = 100; left; left--) {
    if (JSON.stringify(await read()) === JSON.stringify(expected)) return
    await setTimeout(100)
  }
  assert.deepEqual(await read(), expected)
}
const waitForText = (page: Page, text: string) => until(() => plain(page), text)

const paste = (page: Page, type: string, data: string) => page.locator('.note-text').evaluate((text, [type, data]) => {
  const clipboardData = new DataTransfer()
  clipboardData.setData(type, data)
  text.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }))
}, [type, data])

/** Every row of text is on a page, not in a margin or between two pages. */
async function checkPages(page: Page, atLeast: number) {
  const measure = () => page.locator('article.note').evaluate(note => {
    const margin = parseFloat(getComputedStyle(note).paddingTop)
    const sheets = [...note.querySelectorAll('.sheet')].map(sheet => sheet.getBoundingClientRect())
    const texts = document.createTreeWalker(note.querySelector('.note-text')!, NodeFilter.SHOW_TEXT)
    const rows: DOMRect[] = []
    while (texts.nextNode()) {
      const range = document.createRange()
      range.selectNodeContents(texts.currentNode)
      rows.push(...range.getClientRects())
    }
    // A row's box is a little taller than its letters.
    const misplaced = rows.filter(row => !sheets.some(sheet =>
      row.top >= sheet.top + margin - 3 && row.bottom <= sheet.bottom - margin + 3))
    return { sheets: sheets.length, rows: rows.length, misplaced: misplaced.length }
  })
  // A new width is laid out in the next frame.
  let result = await measure()
  for (let left = 10; left && result.misplaced; left--) {
    await setTimeout(100)
    result = await measure()
  }
  const { sheets, rows, misplaced } = result
  assert(sheets >= atLeast && rows > 0, `${sheets} pages, ${rows} rows`)
  assert.equal(misplaced, 0)
}
const longText = Array.from({ length: 24 }, (_, i) =>
  `${i} Bu iki dize karşıtlık kuruyor ama ikisini de reddediyor. Geriye nakarattaki tek istek kalıyor.`).join('\n')

async function unlock(page: Page, password: string) {
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Unlock', exact: true }).click()
}

async function offlineLibrary(page: Page, password: string) {
  const context = page.context()
  const { click, field } = tools(page, 1440)
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  const title = 'Private ' + crypto.randomUUID()
  const body = 'Çevrimdışı ' + crypto.randomUUID()
  await page.getByRole('main').getByRole('button', { name: 'New' }).click()
  await click('Note')
  await field('Name').fill(title)
  await click('Create')
  const editor = field('Note text')
  await editor.fill(body)
  await saved(page)
  const path = page.url()
  const state = JSON.stringify(await context.storageState({ indexedDB: true }))
  assert(!state.includes(title) && !state.includes(body))
  await context.setOffline(true)
  await page.close()
  const reopened = await context.newPage()
  await reopened.goto(path)
  await unlock(reopened, password + 'x')
  await tools(reopened, 1440).alert('Wrong password')
  assert.equal(await reopened.getByText(title).count(), 0)
  await unlock(reopened, password)
  const note = tools(reopened, 1440).field('Note text')
  await waitForText(reopened, body)
  const second = await context.newPage()
  await second.goto(path)
  await unlock(second, password)
  const stale = tools(second, 1440).field('Note text')
  await waitForText(second, body)
  await note.focus()
  await note.press('ControlOrMeta+a')
  await note.press('ArrowRight')
  await note.pressSequentially(' offline')
  await saved(reopened)
  // A stale tab merges with the newer save and keeps its caret after the typed text.
  await stale.focus()
  await stale.press('ControlOrMeta+a')
  await stale.press('ArrowLeft')
  await stale.pressSequentially('Tab two ')
  const merged = 'Tab two ' + body + ' offline'
  await waitForText(second, merged)
  assert.equal(await second.evaluate(() => getSelection()!.focusOffset), 'Tab two '.length)
  await saved(second)
  await second.close()
  await reopened.reload()
  await unlock(reopened, password)
  await waitForText(reopened, merged)
  const menu = tools(reopened, 1440)
  await menu.click('Personal menu')
  await menu.choose('Lock')
  await reopened.getByRole('heading', { name: 'Unlock files' }).waitFor()
  assert.equal(await note.count(), 0)
  await context.setOffline(false)
  console.log('Passed encrypted local storage and offline unlock')
  return { reopened, title, body: merged }
}

async function syncDevices(
  first: Awaited<ReturnType<typeof offlineLibrary>>,
  account: { username: string, password: string, setupKey: string },
) {
  const { reopened: a, title, body } = first
  const writes: string[] = []
  a.on('request', request => {
    if (request.url().endsWith('/sync/write')) writes.push(request.postData()!)
  })
  const synced = (page: Page) => page.getByRole('button', { name: 'Synced', exact: true }).waitFor()
  await unlock(a, account.password)
  await synced(a)
  assert(writes.length && writes.every(data => !data.includes(title) && !data.includes(body)))

  // No shared cookies, IndexedDB, or localStorage.
  const b = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const there = tools(b, 1440)
  await b.goto(url)
  await there.field('Username').fill(account.username)
  await there.secret('Password').fill(account.password)
  await nextStep()
  await there.enterCode(totp(account.setupKey))
  await there.click('Sign in')
  await b.getByRole('link', { name: title, exact: true }).click()
  const note = there.field('Note text')
  await waitForText(b, body)
  await b.context().setOffline(true)
  await note.fill(body + ' from B')
  await saved(b)
  await tools(a, 1440).field('Note text').fill('from A ' + body)
  await saved(a)
  await synced(a)
  await b.context().setOffline(false)
  const merged = 'from A ' + body + ' from B'
  await waitForText(b, merged)
  await synced(b)
  await a.getByTitle('Sync now').click()
  await waitForText(a, merged)
  await synced(a)
  // Commit the upload but drop its response, then restart the sender.
  const committed = a.waitForResponse(response => response.url().endsWith('/sync/write'))
  await a.evaluate(() => {
    const original = window.fetch
    window.fetch = async (...args) => {
      const response = await original(...args)
      if (response.url.endsWith('/sync/write')) throw new TypeError('Connection lost')
      return response
    }
  })
  await tools(a, 1440).field('Note text').fill('Acknowledgement lost')
  assert.equal((await committed).status(), 204)
  await a.getByText('Sync failed · Retry').waitFor()
  const sessionCheck = a.waitForResponse(response => response.url().endsWith('/auth/session'))
  await a.reload()
  assert.equal((await sessionCheck).status(), 200)
  await unlock(a, account.password)
  await synced(a)
  assert.equal(await a.getByRole('link', { name: /conflict copy/ }).count(), 0)

  // A corrupted payload must leave the previous authenticated text intact.
  await b.evaluate(() => {
    const original = window.fetch
    window.fetch = async (...args) => {
      const response = await original(...args)
      if (!response.url.endsWith('/sync/read')) return response
      window.fetch = original
      const file = await response.json()
      file.payload = file.payload.slice(0, 8) + (file.payload[8] === 'A' ? 'B' : 'A') + file.payload.slice(9)
      return Response.json(file)
    }
  })
  await b.getByTitle('Sync now').click()
  await b.getByText('Sync failed · Retry').waitFor()
  await waitForText(b, merged)
  await b.getByTitle('Sync now').click()
  await synced(b)
  await waitForText(b, 'Acknowledgement lost')

  // Two devices organize the same files.
  const here = tools(a, 1440)
  const pull = async (page: Page) => {
    await page.getByTitle('Sync now').click()
    await synced(page)
  }
  const create = async (kind: string, name: string) => {
    await a.getByRole('complementary').getByRole('button', { name: 'New' }).click()
    await here.click(kind)
    await here.field('Name').fill(name)
    await here.click('Create')
  }
  await create('Folder', 'Poems')
  await a.getByRole('button', { name: 'Poems', exact: true }).waitFor()
  await here.click(`Actions for ${title}`)
  await here.choose('Move')
  await a.getByRole('combobox', { name: 'Location' }).selectOption({ label: 'Inbox / Poems' })
  await here.click('Move')
  await a.locator('.branch .branch').getByRole('link', { name: title }).waitFor()
  await synced(a)
  await b.context().setOffline(true)
  await there.click(`Actions for ${title}`)
  await there.choose('Rename')
  await there.field('Name').fill('Renamed on B')
  await there.click('Rename')
  await b.context().setOffline(false)
  await b.locator('.branch .branch').getByRole('link', { name: 'Renamed on B' }).waitFor()
  await synced(b)
  await pull(a)
  await a.locator('.branch .branch').getByRole('link', { name: 'Renamed on B' }).waitFor()

  // B hasn't seen that its note is deleted, and what it writes is kept.
  await b.context().setOffline(true)
  await note.fill('Written after the delete')
  await saved(b)
  await here.click('Actions for Poems')
  await here.choose('Delete')
  await a.getByText('Delete “Poems” and everything in it (1)').waitFor()
  await here.click('Delete')
  await a.getByRole('link', { name: 'Renamed on B' }).waitFor({ state: 'detached' })
  await here.home()
  await synced(a)
  await b.context().setOffline(false)
  await b.getByText('You edited a note that was deleted elsewhere.').click()
  await b.getByRole('button', { name: 'Poems', exact: true }).waitFor({ state: 'detached' })
  // Its folder is gone, so it's in the Inbox.
  await b.getByRole('link', { name: 'Renamed on B' }).click()
  await waitForText(b, 'Written after the delete')
  await synced(b)
  await pull(a)
  await a.getByRole('link', { name: 'Renamed on B' }).waitFor()
  console.log('Passed rename, move and delete on two devices')

  // Formatting, typed and pasted, and merged between two devices.
  await create('Note', 'Formatted')
  const text = here.field('Note text')
  await text.click()
  await a.keyboard.type('# Plan\nFirst ')
  await a.keyboard.press('ControlOrMeta+b')
  await a.keyboard.type('bold')
  await a.keyboard.press('ControlOrMeta+b')
  await a.keyboard.type(' word\n- one\n')
  await a.keyboard.press('Tab')
  await a.keyboard.type('two\n\n\n[] task')
  await text.getByRole('checkbox').check()
  // The caret is still in the task.
  await a.keyboard.type('s\n\n---')
  const typed = ['heading: Plan', 'text: First **bold** word', 'bullet: one', 'bullet 1: two', 'task done: tasks', 'divider: ', 'text: ']
  assert.deepEqual(await lines(a), typed)
  // Longer than the pause that starts another undo step.
  await setTimeout(600)
  await paste(a, 'text/html', '<h1>Pasted</h1><ol><li>x</li></ol><table><tr><td>c</td><td>d</td></tr></table>')
  const pasted = [...typed.slice(0, -1), 'heading: Pasted', 'number: x', 'text: c', 'text: d']
  assert.deepEqual(await lines(a), pasted)
  await a.keyboard.press('ControlOrMeta+z')
  assert.deepEqual(await lines(a), typed)
  await a.keyboard.press('ControlOrMeta+Shift+z')
  assert.deepEqual(await lines(a), pasted)
  await saved(a)
  await synced(a)
  await pull(b)
  await b.getByRole('link', { name: 'Formatted', exact: true }).click()
  await until(() => lines(b), pasted)
  await b.context().setOffline(true)
  await note.getByRole('checkbox').uncheck()
  await saved(b)
  await a.locator('.note-text strong').dblclick()
  await here.click('Bold')
  await saved(a)
  await synced(a)
  await b.context().setOffline(false)
  const both = pasted.map(line => line.replace('task done', 'task').replaceAll('**', ''))
  await until(() => lines(b), both)
  await synced(b)
  await pull(a)
  await until(() => lines(a), both)
  // Undo takes back this device's own change only.
  await note.getByText('First bold word').click()
  await b.keyboard.press('ControlOrMeta+z')
  await until(() => lines(b), both.map(line => line.replace('task:', 'task done:')))
  await saved(b)
  await synced(b)
  console.log('Passed the note editor on two devices')

  const original = Buffer.alloc(2 * 1024 * 1024 + 17, 0x6a)
  original.write('private attachment bytes')
  const name = 'Private attachment.bin'
  const uploaded: number[] = []
  a.on('request', request => {
    if (request.url().endsWith('/sync/upload')) uploaded.push(request.postDataJSON().index)
  })
  // Drop the first chunk response. A retry should resume at chunk one.
  await a.evaluate(() => {
    const original = window.fetch
    window.fetch = async (...args) => {
      const response = await original(...args)
      if (response.url.endsWith('/sync/upload')) {
        window.fetch = original
        throw new TypeError('Connection lost')
      }
      return response
    }
  })
  await a.getByRole('complementary').getByRole('button', {name: 'New'}).click()
  await a.locator('input[type=file]').setInputFiles({name, mimeType: 'application/octet-stream', buffer: original})
  await a.getByText('Stopped at 0%').waitFor()
  if (shots) await a.screenshot({ path: `${shots}/Upload.png` })
  await here.click(`Resume uploading ${name}`)
  await synced(a)
  await a.getByRole('list', { name: 'Uploads' }).waitFor({ state: 'detached' })
  assert.deepEqual(uploaded, [0, 1, 2])
  await b.getByTitle('Sync now').click()
  await b.getByRole('link', { name, exact: true }).click()
  const download = b.waitForEvent('download')
  await b.getByRole('link', {name:'Download'}).click()
  assert.deepEqual(await readFile(await (await download).path()), original)
  // Exercise the real file chooser, a text preview and a locally generated PDF.
  const pick = async (name: string, mimeType: string, buffer: Buffer) => {
    await b.getByRole('complementary').getByRole('button', {name: 'New'}).click()
    const picker = b.waitForEvent('filechooser')
    await there.click('Upload')
    await (await picker).setFiles({name, mimeType, buffer})
    await b.getByRole('main').getByText(name, {exact:true}).waitFor()
    await synced(b)
  }
  // An uploaded file can be renamed too, and its content goes away with it.
  await here.click(`Actions for ${name}`)
  await here.choose('Rename')
  await here.field('Name').fill('Renamed.bin')
  await here.click('Rename')
  await synced(a)
  await pull(b)
  await there.click('Actions for Renamed.bin')
  await there.choose('Delete')
  await there.click('Delete')
  await synced(b)
  await pull(a)
  await a.getByRole('link', { name: 'Renamed.bin' }).waitFor({ state: 'detached' })
  await pick('Text.txt', 'text/plain', Buffer.from('Hello İstanbul'))
  await b.locator('pre').filter({hasText:'Hello İstanbul'}).waitFor()
  const png = await b.screenshot()
  await pick('Screen.png', 'image/png', png)
  await b.waitForFunction(() => (document.querySelector<HTMLImageElement>('.attachment img')?.naturalWidth ?? 0) > 0)
  await pick('Page.pdf', 'application/pdf', await b.pdf())
  await b.locator('.page canvas').waitFor()
  console.log('Passed Loro merge, encrypted upload resume and two-device download')
  await readFiles(b, pick, (page = b) => unlock(page, account.password))
  await a.close()
  await b.close()
}

async function accounts(page: Page, width: number) {
  const { click, enterCode, field, secret, screen, alert, signOut, home } = tools(page, width)

  // The same steps end a signup and a recovery.
  async function enroll(action: string) {
    await screen('Password')
    await secret('New password').fill('password1234')
    await click('Continue')
    await alert('Too easy to guess')
    await click('Suggest a passphrase')
    await page.waitForFunction(() => document.querySelector<HTMLInputElement>('[autocomplete=new-password]')!.value.includes(' '))
    const password = await secret('New password').inputValue()
    await click('Continue')
    await screen('Recovery')
    await field('Secret question').fill('Which words?')
    const answer = 'lilac telescope river velvet anchovy'
    await secret('Secret answer').fill(answer)
    await click('Continue')
    await screen('Recovery kit')
    const download = page.waitForEvent('download')
    await click('Save kit')
    const kit = await (await download).path()
    await click('Continue')
    await screen('Authenticator')
    const setupKey = await field('Setup key').inputValue()
    const code = totp(setupKey)
    await enterCode(String((Number(code) + 1) % 1_000_000).padStart(6, '0'))
    await click(action)
    await alert('Wrong code, or more than 15 minutes passed')
    // Coming back from the authenticator app must not lose the signup.
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await enterCode(totp(setupKey))
    await click(action)
    await home()
    return { password, answer, kit, setupKey }
  }

  const username = `smoke_${crypto.randomUUID().slice(0, 8)}`
  const invite = execFileSync('bun', ['api:invite'], { cwd: '../..', encoding: 'utf8', stdio: 'pipe' }).trim().split('\n').at(-1)!
  await page.goto(url)
  await screen('Sign in')
  await page.getByRole('link', { name: 'Create account' }).click()
  await screen('Create account')
  // Opening the page directly works too.
  await page.reload()
  await field('Invite').fill('wrong')
  await field('Username').fill(username)
  await click('Continue')
  await alert('Invite is wrong, used or expired')
  await screen('Create account')
  await field('Invite').fill(invite)
  await click('Continue')
  const first = await enroll('Create account')
  await signOut()

  // Each code works once.
  await nextStep()
  await field('Username').fill(username.toUpperCase())
  await secret('Password').fill(first.password + 'x')
  await enterCode(totp(first.setupKey))
  await click('Sign in')
  await alert('Wrong username, password or code')
  await secret('Password').fill(first.password)
  // A slow browser takes longer than the code lasts, so it isn't sent.
  const sent: string[] = []
  page.on('request', request => sent.push(new URL(request.url()).pathname))
  await page.evaluate(() => {
    const now = Date.now
    let late = 0
    Date.now = () => now() + (late += 30_000)
    Object.assign(window, { restoreClock: () => { Date.now = now } })
  })
  await click('Sign in')
  await alert('This took so long that the code expired. Enter a new one')
  assert(!sent.includes('/auth/login'))
  await page.evaluate(() => (window as unknown as { restoreClock(): void }).restoreClock())
  await click('Sign in')
  await home()
  await signOut()

  // The page keeps drawing while it derives the keys, so a second tap can't send them again.
  await nextStep()
  await field('Username').fill(username)
  await secret('Password').fill(first.password)
  await enterCode(totp(first.setupKey))
  const order = await page.evaluateHandle(() => {
    const order: string[] = []
    const button = document.querySelector('button[type=submit]')!
    new MutationObserver(() => order.push('disabled')).observe(button, { attributeFilter: ['disabled'] })
    const original = window.fetch
    window.fetch = (...args) => {
      order.push(String(args[0]))
      return original(...args)
    }
    return order
  })
  await click('Sign in')
  await home()
  assert.deepEqual((await order.jsonValue()).slice(0, 2), ['disabled', '/auth/login'])
  await page.reload()
  await unlock(page, first.password)
  await home()
  await signOut()

  await page.getByRole('link', { name: 'Recover account' }).click()
  await page.getByLabel('Kit file', { exact: true }).setInputFiles(first.kit)
  await page.getByText('Which words?').waitFor()
  await secret('Secret answer').fill(first.answer + 'x')
  await click('Continue')
  await alert('Wrong username, recovery key or answer')
  await secret('Secret answer').fill(first.answer)
  await screen('Recover account')
  await click('Continue')
  return { username, ...await enroll('Recover account') }
}

/** Turkish from the browser's settings, then English by choice. */
async function languages() {
  const context = await browser.newContext({ locale: 'tr-TR', viewport: { width: 320, height: 640 } })
  // Like a browser without a JavaScript JIT.
  await context.addInitScript(() => { Reflect.deleteProperty(window, 'WebAssembly') })
  const page = await context.newPage()
  const { click, field, screen, alert } = tools(page, 320)
  const language = () => page.evaluate(() => document.documentElement.lang)
  await page.goto(`${url}/recover`)
  await screen('Hesabı kurtar')
  assert.equal(await language(), 'tr')
  await page.getByRole('alert').getByText(/^Bu tarayıcı burada WebAssembly/).waitFor()
  await click('Gizli yanıt alanını göster')
  // An error from the app's own checks, not the browser's or the API's.
  await field('Kullanıcı adı').fill('owl')
  await field('Kurtarma anahtarı').fill('12')
  await field('Gizli yanıt').fill('lilac telescope river velvet')
  await click('Devam et')
  await alert('Kurtarma anahtarını kontrol edin')
  await click('Geri')
  await screen('Giriş yap')
  await click('Dil')
  await page.getByRole('menuitemradio', { name: 'English' }).click()
  await screen('Sign in')
  await page.getByRole('button', { name: 'Show password', exact: true }).waitFor()
  await page.reload()
  await screen('Sign in')
  assert.equal(await language(), 'en')
  await context.close()
  console.log('Passed Turkish and English')
}

/** Changes everything in the settings, then deletes the account. */
async function settings(page: Page, width: number, account: { username: string, password: string, setupKey: string }) {
  const { click, enterCode, field, secret, screen, alert } = tools(page, width)
  const open = async () => {
    await page.goto(`${url}/settings`)
    await unlock(page, account.password)
    await page.getByRole('heading', { name: 'Devices' }).waitFor()
    await page.getByText('This device').waitFor()
  }
  const follow = (name: string) => page.getByRole('link', { name }).click()
  const code = async () => {
    // Each code works once.
    await nextStep()
    await enterCode(totp(account.setupKey))
  }

  // A second browser, to be signed out from here.
  const other = await (await browser.newContext()).newPage()
  const there = tools(other, 1280)
  await nextStep()
  await other.goto(url)
  await there.field('Username').fill(account.username)
  await there.secret('Password').fill(account.password)
  await there.enterCode(totp(account.setupKey))
  await there.click('Sign in')
  await there.home()

  await open()
  await page.getByText('Other device').waitFor()
  await page.getByText(/^Last used \w{3} \d{1,2}, \d{4}$/).first().waitFor()
  await checkWidth(page)
  if (shots) await page.screenshot({ path: `${shots}/${width}-Settings.png` })
  await click('Sign out device')
  await page.getByText('Other device').waitFor({ state: 'detached' })
  await other.reload()
  await there.screen('Sign in')
  await other.context().close()

  await follow('Change password')
  await secret('Password').fill('not my password')
  const password = 'anchovy river velvet lilac telescope'
  await secret('New password').fill(password)
  await enterCode('000000')
  await click('Change password')
  await alert('Wrong password')
  await screen('Change password')
  await secret('Password').fill(account.password)
  await code()
  await click('Change password')
  await page.getByText('This device').waitFor()

  await follow('Replace recovery kit')
  await field('Secret question').fill('Other words?')
  await secret('Secret answer').fill('copper lantern meadow violin harbor')
  await click('Continue')
  await click('Save kit')
  await click('Continue')
  await screen('Replace recovery kit')
  // Needs the key that was locked again by the new password.
  await secret('Password').fill(password)
  await code()
  await click('Replace recovery kit')
  await page.getByText('This device').waitFor()

  await follow('Delete account')
  await screen('Delete account')
  await secret('Password').fill(password)
  await code()
  await click('Delete account')
  await screen('Sign in')
  await field('Username').fill(account.username)
  await secret('Password').fill(password)
  await enterCode('000000')
  await click('Sign in')
  await alert('Wrong username, password or code')
}

// Exercise the production bundle and generated health client through Axum.
// Full Chromium, because the smaller headless one doesn't draw on every Mac.
const browser = await chromium.launch({ channel: 'chromium' })
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' })
  // Exercise remembered sessions and encrypted sync without newer signal helpers.
  await context.addInitScript(() => {
    Object.defineProperty(AbortSignal, 'any', { value: undefined })
    Object.defineProperty(AbortSignal, 'timeout', { value: undefined })
  })
  const phone = await browser.newContext({ viewport: { width: 320, height: 640 }, colorScheme: 'light' })
  const small = await phone.newPage()
  const desktop = await context.newPage()
  const [personal, account] = await Promise.all([accounts(desktop, 1440), accounts(small, 320), languages()])
  const storageState = await context.storageState()
  console.log('Passed signup, sign-in and recovery')
  const changes = settings(small, 320, account).then(() => console.log('Passed settings'))
  // Handled below. This only keeps an early failure from ending the script.
  changes.catch(() => {})

  await syncDevices(await offlineLibrary(desktop, personal.password), personal)
  for (const [width, height] of [[1440, 900], [768, 1024], [390, 844], [320, 640]]) {
    const page = await browser.newPage({
      storageState,
      viewport: { width, height },
      colorScheme: width === 768 ? 'light' : 'dark',
    })
    const { click, choose } = tools(page, width)

    await page.goto(url)
    await unlock(page, personal.password)
    const create = page.getByRole('main').getByRole('button', { name: 'New' })
    await create.click()
    await click('Note')
    const name = `Example ${width}`
    await page.getByLabel('Name', { exact: true }).fill(name)
    await click('Create')
    await page.getByRole('heading', { name }).waitFor()
    await page.getByRole('textbox', { name: 'Note text' }).click()
    await paste(page, 'text/plain', longText)
    assert.equal(await plain(page), longText)
    await checkPages(page, 2)
    await saved(page)
    if (width >= 900) await click('Close sidebar')
    await click('Open sidebar')
    await page.getByRole('link', { name, exact: true }).click()
    await page.reload()
    await unlock(page, personal.password)
    await page.getByRole('heading', { name }).waitFor()
    await page.locator('.note-text').getByText('23 Bu iki dize').waitFor()
    await checkPages(page, 2)
    await checkWidth(page)
    if (shots) await page.screenshot({ path: `${shots}/${width}-Note.png` })
    await click('Draw')
    await checkPages(page, 2)
    await click('More')
    await page.getByText('Connected', { exact: true }).waitFor()
    await choose('Rename')
    await page.getByRole('textbox', { name: 'Name' }).fill('A much longer example that does not fit in the sidebar')
    if (shots) await page.screenshot({ path: `${shots}/${width}-Rename.png` })
    await click('Rename')
    await page.getByRole('heading', { name: 'A much longer example' }).waitFor()
    await checkWidth(page)
    if (width < 900) await click('Open sidebar')
    await click('Actions for A much longer example that does not fit in the sidebar')
    if (shots) await page.screenshot({ path: `${shots}/${width}-Actions.png` })
    await choose('Delete')
    if (shots) await page.screenshot({ path: `${shots}/${width}-Delete.png` })
    await click('Delete')
    await create.waitFor()
    await page.close()
    console.log(`Passed at ${width} × ${height}`)
  }
  await changes
} finally {
  await browser.close()
}
