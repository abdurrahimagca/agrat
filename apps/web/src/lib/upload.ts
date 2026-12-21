import { api, call, type Item } from './api'

const chunk = 8 * 1024 * 1024

/** Uploads a file in one request, or in 8 MiB parts above that. Files are capped at 1 GiB. */
export async function upload(file: File, space_id: string, area: Item['area'], parent?: string) {
  const query = { space_id, area, name: file.name, ...(parent ? { parent_id: parent } : {}) }
  const headers = { 'Content-Type': file.type || 'application/octet-stream' }
  if (file.size <= chunk) {
    const done = await call(api.uploads.$post({ query }, { headers, init: { body: file } }))
    if (!('id' in done)) throw new Error('Upload failed')
    return done
  }
  if (file.size > 128 * chunk) throw new Error('File exceeds 1 GiB')

  const started = await call(api.uploads.$post({ query: { ...query, multipart: '1' } }, { headers }))
  if (!('upload' in started)) throw new Error('Upload failed')
  const version = started.upload
  try {
    const parts: { partNumber: number; etag: string }[] = []
    for (let offset = 0; offset < file.size; offset += chunk) {
      const param = { version, part: String(parts.length + 1) }
      const body = file.slice(offset, offset + chunk)
      parts.push(await call(api.uploads[':version'][':part'].$put({ param }, { init: { body } })))
    }
    return await call(api.uploads[':version'].complete.$post({ param: { version }, json: parts }))
  } catch (err) {
    await api.uploads[':version'].$delete({ param: { version } }).catch(() => {})
    throw err
  }
}
