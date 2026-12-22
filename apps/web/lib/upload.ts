import { api, type Destination } from './api'

/** Cloudflare refuses larger requests on its Free plan. */
export const MAX_FILE_SIZE = 100_000_000

const STALLED = 30_000 // Without any progress for this long, the connection is as good as gone.
const STILL_SAVING = 180_000 // After the last byte is sent there's no more progress, but the server may need a while.

/**
 * Uploads a file. Calls onprogress with how much has been sent, from 0 to 1. Rejects if it fails, if the signal aborts
 * it, or if it stops moving: a browser waits forever for a connection that died without closing.
 */
export function uploadFile(
  file: File,
  to: Destination,
  { onprogress, signal }: { onprogress: (sent: number) => void; signal: AbortSignal },
): Promise<void> {
  const url = api.files.$url({ query: { ...to, parent_id: to.parent_id ?? undefined, name: file.name } })

  // XMLHttpRequest, because fetch can't report upload progress.
  return new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest()
    const abort = () => request.abort()
    let stalling: ReturnType<typeof setTimeout> | undefined
    const expectProgressIn = (ms: number) => {
      clearTimeout(stalling)
      stalling = setTimeout(abort, ms)
    }

    request.upload.onprogress = ({ loaded, total }) => {
      expectProgressIn(STALLED)
      if (total) onprogress(loaded / total)
    }
    request.upload.onload = () => {
      expectProgressIn(STILL_SAVING)
      onprogress(1)
    }
    // Runs at the end of every request, however it ended.
    request.onloadend = () => {
      clearTimeout(stalling)
      signal.removeEventListener('abort', abort)
      if (request.status === 201) resolve()
      else reject(new Error(`upload failed with status ${request.status}`))
    }
    signal.addEventListener('abort', abort)
    request.open('POST', url)
    request.send(file)
    expectProgressIn(STALLED)
  })
}
