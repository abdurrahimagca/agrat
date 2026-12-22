import { api, type Destination } from './api'

/** Cloudflare refuses larger requests on its Free plan. */
export const MAX_FILE_SIZE = 100_000_000

/** Uploads a file. Calls onprogress with how much has been sent, from 0 to 1. */
export function uploadFile(file: File, to: Destination, onprogress: (sent: number) => void): Promise<void> {
  const url = api.files.$url({ query: { ...to, parent_id: to.parent_id ?? undefined, name: file.name } })

  // XMLHttpRequest, because fetch can't report upload progress.
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest()
    const fail = () => reject(new Error(`upload failed with status ${request.status}`))
    request.upload.onprogress = (event) => event.lengthComputable && onprogress(event.loaded / event.total)
    request.onload = () => (request.status === 201 ? resolve() : fail())
    request.onerror = fail
    request.open('POST', url)
    request.send(file)
  })
}
