import type { Destination } from './api'
import { MAX_FILE_SIZE, uploadFile } from './upload'

type Upload = { file: File; to: Destination; sent: number; error: string | null }

/** The files being uploaded. A finished one leaves the list, and a failed one stays until it's retried or dismissed. */
export class Uploads {
  list = $state<Upload[]>([])
  readonly running = $derived(this.list.some((upload) => !upload.error))

  constructor(private onuploaded: (to: Destination) => void) {}

  /** Uploads files one after another. */
  async add(files: File[], to: Destination) {
    if (!files.length) return
    this.list.push(...files.map((file) => ({ file, to, sent: 0, error: null })))
    for (const upload of this.list.slice(-files.length)) await this.start(upload)
  }

  async start(upload: Upload) {
    if (upload.file.size > MAX_FILE_SIZE) {
      upload.error = 'Too large'
      return
    }
    upload.sent = 0
    upload.error = null
    try {
      await uploadFile(upload.file, upload.to, (sent) => (upload.sent = sent))
      this.dismiss(upload)
      this.onuploaded(upload.to)
    } catch {
      upload.error = "Couldn't upload"
    }
  }

  dismiss(upload: Upload) {
    this.list = this.list.filter((other) => other !== upload)
  }
}
