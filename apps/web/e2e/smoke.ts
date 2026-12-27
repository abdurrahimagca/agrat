import { strict as assert } from 'node:assert'
import { execFileSync } from 'node:child_process'
import { setTimeout } from 'node:timers/promises'
import { hmac } from '@noble/hashes/hmac.js'
import { sha1 } from '@noble/hashes/legacy.js'
import { chromium, type Page } from 'playwright'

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
  await click('Sign in')
  await home()
  await page.reload()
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
  const page = await context.newPage()
  const { click, field, screen, alert } = tools(page, 320)
  const language = () => page.evaluate(() => document.documentElement.lang)
  await page.goto(`${url}/recover`)
  await screen('Hesabı kurtar')
  assert.equal(await language(), 'tr')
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
  const phone = await browser.newContext({ viewport: { width: 320, height: 640 }, colorScheme: 'light' })
  const small = await phone.newPage()
  const [, account] = await Promise.all([accounts(await context.newPage(), 1440), accounts(small, 320), languages()])
  const storageState = await context.storageState()
  console.log('Passed signup, sign-in and recovery')
  const changes = settings(small, 320, account).then(() => console.log('Passed settings'))
  // Handled below. This only keeps an early failure from ending the script.
  changes.catch(() => {})

  for (const [width, height] of [[1440, 900], [768, 1024], [390, 844], [320, 640]]) {
    const page = await browser.newPage({
      storageState,
      viewport: { width, height },
      colorScheme: width === 768 ? 'light' : 'dark',
    })
    const click = (name: string) => page.getByRole('button', { name, exact: true }).click()

    await page.goto(url)
    const create = page.getByRole('main').getByRole('button', { name: 'New' })
    await create.click()
    await click('Note')
    await page.getByLabel('Name', { exact: true }).fill('Example')
    await click('Create')
    await page.getByRole('heading', { name: 'Example' }).waitFor()
    if (width >= 900) await click('Close sidebar')
    await click('Open sidebar')
    await page.getByRole('link', { name: 'Tez notları' }).click()
    await page.getByRole('heading', { name: 'Tez notları' }).waitFor()
    await page.reload()
    await page.getByRole('heading', { name: 'Tez notları' }).waitFor()
    await checkWidth(page)
    await click('Yunus Emre Divanı, page 21')
    await page.getByRole('heading', { name: 'Bana Seni Gerek Seni' }).waitFor()
    await page.goBack()
    await page.getByRole('heading', { name: 'Tez notları' }).waitFor()
    await page.goForward()
    await checkWidth(page)
    await click('Appearance')
    await click('Black')
    await page.keyboard.press('Escape')
    await click('Draw')
    await click('More')
    await page.getByText('Connected', { exact: true }).waitFor()
    await page.getByRole('menuitem', { name: 'Close file' }).click()
    await create.waitFor()
    await page.close()
    console.log(`Passed at ${width} × ${height}`)
  }
  await changes
} finally {
  await browser.close()
}
