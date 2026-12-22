import { api, call, type Destination, type UploadedPart } from './api'

/** Uploads a file part by part. Calls onprogress with how much has been sent, from 0 to 1. */
export async function uploadFile(file: File, to: Destination, onprogress: (sent: number) => void) {
  const { id: uploadId, part_size } = await call(
    api.uploads.$post({ json: { ...to, name: file.name, size: file.size } }),
  )
  const upload = api.uploads[':uploadId']

  try {
    const parts: UploadedPart[] = []
    for (let start = 0; start < file.size; start += part_size) {
      const partNumber = String(parts.length + 1)
      const body = file.slice(start, start + part_size)
      parts.push(await call(upload.parts[':partNumber'].$put({ param: { uploadId, partNumber } }, { init: { body } })))
      onprogress(Math.min(1, (start + part_size) / file.size))
    }
    await call(upload.complete.$post({ param: { uploadId }, json: { parts } }))
  } catch (err) {
    // If this fails too, the server drops the upload by itself after a week.
    await upload.$delete({ param: { uploadId } }).catch(() => {})
    throw err
  }
}
