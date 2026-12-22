import type { Destination } from './api'
import { MAX_FILE_SIZE, uploadFile } from './upload'

const AT_ONCE = 3 // So a stuck file doesn't keep the others waiting until it's given up.

export class Upload {
  /** From 0 to 1. */
  sent = $state(0)
  state = $state<'waiting' | 'sending' | 'stopped' | 'too large'>('waiting')
  readonly failed = $derived(this.state === 'stopped' || this.state === 'too large')
  request?: AbortController

  constructor(
    readonly file: File,
    readonly to: Destination,
  ) {
    if (file.size > MAX_FILE_SIZE) this.state = 'too large'
  }
}

/** The files being uploaded. A finished one leaves the list, and a failed one stays until it's retried or cancelled. */
export class Uploads {
  list = $state<Upload[]>([])
  readonly running = $derived(this.list.some((upload) => !upload.failed))

  constructor(private onuploaded: (to: Destination) => void) {}

  add(files: File[], to: Destination) {
    this.list.push(...files.map((file) => new Upload(file, to)))
    this.#startWaiting()
  }

  /** Sends the whole file again, because the server doesn't keep half a file. */
  retry(upload: Upload) {
    upload.sent = 0
    upload.state = 'waiting'
    this.#startWaiting()
  }

  cancel(upload: Upload) {
    this.#remove(upload)
    upload.request?.abort()
  }

  #startWaiting() {
    const free = AT_ONCE - this.list.filter((upload) => upload.state === 'sending').length
    const next = this.list.filter((upload) => upload.state === 'waiting').slice(0, Math.max(0, free))
    for (const upload of next) this.#send(upload)
  }

  async #send(upload: Upload) {
    upload.state = 'sending'
    upload.request = new AbortController()
    try {
      const { signal } = upload.request
      await uploadFile(upload.file, upload.to, { signal, onprogress: (sent) => (upload.sent = sent) })
      this.#remove(upload)
      this.onuploaded(upload.to)
    } catch {
      upload.state = 'stopped'
    }
    this.#startWaiting()
  }

  #remove(upload: Upload) {
    this.list = this.list.filter((other) => other !== upload)
  }
}
