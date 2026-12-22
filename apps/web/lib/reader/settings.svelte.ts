import { MediaQuery } from 'svelte/reactivity'
import { api, type ReaderSettings } from '../api'
import { currentTheme } from './themes'

const DEFAULTS: Required<ReaderSettings> = {
  theme: 'auto',
  themes: [],
  font: 'literata',
  size: 20,
  weight: 400,
  line_height: 1.6,
  letter_spacing: 0,
  align: 'original',
  hyphens: true,
  paragraph_gap: 0.6,
  indent: 0,
  layout: 'pages',
  columns: 2,
  width: 640,
  margin: 48,
  animated: true,
  ruler: 0,
  scroll_speed: 30,
  pdf_layout: 'scroll',
  two_pages: false,
  live_format: true,
  line_numbers: false,
  spellcheck: true,
  dim: false,
  typewriter: false,
}

const SAVE_DELAY = 1000

/** How documents look, and how the editor behaves. Changes apply right away and are saved to the account shortly after. */
class Settings {
  current = $state(DEFAULTS)
  readonly #prefersDark = new MediaQuery('prefers-color-scheme: dark')
  readonly theme = $derived(currentTheme(this.current, this.#prefersDark.current))
  #saving?: ReturnType<typeof setTimeout>

  load(saved: ReaderSettings | null) {
    this.current = { ...DEFAULTS, ...saved }
  }

  set(changes: ReaderSettings) {
    Object.assign(this.current, changes)
    clearTimeout(this.#saving)
    this.#saving = setTimeout(() => {
      // If this fails, the next change saves everything again.
      api.me['reader-settings'].$put({ json: this.current }).catch(() => {})
    }, SAVE_DELAY)
  }

  /** Back to the defaults, but keeps the themes you made. */
  reset() {
    this.set({ ...DEFAULTS, themes: this.current.themes })
  }
}

export const settings = new Settings()
