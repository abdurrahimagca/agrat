import type { Text } from '@codemirror/state'
import { api, contentUrl } from '../api'
import { decodeText, unixLines } from '../reader/text'

const SAVE_DELAY = 2000

/** A text file being edited. It saves by itself, every two seconds at most. */
export class TextFile {
  /** "conflict" means that another version was saved elsewhere, and that saving waits for the user to pick one. */
  state = $state<'saved' | 'saving' | 'failed' | 'conflict'>('saved')
  #version: string | null = null // The ETag of the version being edited. An empty note has none.
  #windowsLines = false
  #unsaved: Text | null = null
  #timer?: ReturnType<typeof setTimeout>
  #saving?: Promise<void>

  constructor(private readonly itemId: string) {}

  /** Downloads the text. Changes that weren't saved are forgotten. */
  async load(): Promise<string> {
    const { version, text } = await this.#download()
    this.#version = version
    this.#windowsLines = text.includes('\r\n')
    this.#unsaved = null
    this.state = 'saved'
    return unixLines(text)
  }

  /** Whether someone saved another version since, when there's nothing of ours to lose. */
  async isOutdated(): Promise<boolean> {
    if (this.state !== 'saved') return false
    const before = this.#version
    const { version } = await this.#download()
    return this.state === 'saved' && this.#version === before && version !== before
  }

  change(text: Text) {
    this.#unsaved = text
    if (this.state === 'conflict') return
    this.state = 'saving'
    this.#timer ??= setTimeout(() => this.flush(), SAVE_DELAY)
  }

  /** Saves right away. Resolves when everything is saved, or when it can't be. */
  flush(): Promise<void> {
    clearTimeout(this.#timer)
    this.#timer = undefined
    return (this.#saving ??= this.#save().finally(() => (this.#saving = undefined)))
  }

  /** Ends a conflict by saving this text over the other version. */
  async overwrite() {
    this.#version = (await this.#download()).version
    this.state = 'saving'
    await this.flush()
  }

  async #save() {
    while (this.#unsaved && this.state !== 'conflict') {
      const saving = this.#unsaved
      try {
        const response = await this.#upload(saving.toString())
        if (!response.ok) {
          const status: number = response.status
          this.state = status === 412 ? 'conflict' : 'failed'
          return
        }
        this.#version = response.headers.get('etag')
      } catch {
        this.state = 'failed'
        return
      }
      if (this.#unsaved === saving) {
        this.#unsaved = null
        this.state = 'saved'
      }
    }
  }

  #upload(text: string) {
    const body = this.#windowsLines ? text.replaceAll('\n', '\r\n') : text
    const headers: Record<string, string> = this.#version ? { 'if-match': this.#version } : {}
    return api.items[':itemId'].content.$put({ param: { itemId: this.itemId } }, { init: { body }, headers })
  }

  async #download() {
    const response = await fetch(contentUrl(this.itemId))
    if (!response.ok) throw new Error(`download failed with status ${response.status}`)
    return { version: response.headers.get('etag'), text: decodeText(await response.arrayBuffer()) }
  }
}
