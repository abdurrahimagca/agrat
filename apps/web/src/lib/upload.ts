import type { Item } from './api'

const chunk = 8 * 1024 * 1024

async function send(url: string, options: RequestInit) {
  const response = await fetch(url, options)
  if (!response.ok) throw new Error('Upload failed')
  return response.json()
}

export async function upload(file: File, space_id: string, area: Item['area'], parent?: string) {
  const params = new URLSearchParams({ space_id, area, name: file.name })
  if (parent) params.set('parent_id', parent)
  const start = '/api/uploads?' + params
  const headers = { 'Content-Type': file.type || 'application/octet-stream' }
  if (file.size <= chunk) return send(start, { method: 'POST', body: file, headers })
  if (file.size > 128 * chunk) throw new Error('File exceeds 1 GiB')
  const { upload } = await send(start + '&multipart=1', { method: 'POST', headers })
  const path = '/api/uploads/' + upload
  try {
    const parts = []
    for (let offset = 0; offset < file.size; offset += chunk) {
      const body = file.slice(offset, offset + chunk)
      parts.push(await send(path + '/' + (parts.length + 1), { method: 'PUT', body }))
    }
    return await send(path + '/complete', {
      method: 'POST', body: JSON.stringify(parts), headers: { 'Content-Type': 'application/json' },
    })
  } catch (err) {
    await fetch(path, { method: 'DELETE' }).catch(() => {})
    throw err
  }
}
