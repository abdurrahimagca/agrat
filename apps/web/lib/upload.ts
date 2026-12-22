import { api, call, type Destination } from './api'

/** Uploads a file. Calls onprogress with how much has been sent, from 0 to 1. */
export async function uploadFile(file: File, to: Destination, onprogress: (sent: number) => void) {
  const { id: uploadId, url } = await call(api.uploads.$post({ json: { ...to, name: file.name, size: file.size } }))
  const upload = api.uploads[':uploadId']
  try {
    await put(url, file, onprogress)
    await call(upload.complete.$post({ param: { uploadId } }))
  } catch (err) {
    // If this fails too, the server drops the upload by itself after a day.
    await upload.$delete({ param: { uploadId } }).catch(() => {})
    throw err
  }
}

/** Sends a file straight to storage. Uses XMLHttpRequest because fetch can't report upload progress. */
const put = (url: string, file: File, onprogress: (sent: number) => void) =>
  new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest()
    const fail = () => reject(new Error(`storage answered ${request.status || 'nothing'}`))
    request.upload.onprogress = (event) => onprogress(event.loaded / event.total)
    request.onload = () => (request.status === 200 ? resolve() : fail())
    request.onerror = fail
    request.open('PUT', url)
    request.send(file)
  })
