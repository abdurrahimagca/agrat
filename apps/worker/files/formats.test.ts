import { expect, test } from 'vitest'
import { formatOf } from './formats'

test('the format comes from the extension', () => {
  expect(formatOf('Photo.of.me.JPEG')).toEqual({ format: 'jpg', mime: 'image/jpeg' })
  expect(formatOf('Notes.markdown').format).toBe('md')
})

test('anything else is plain bytes', () => {
  const unknown = { format: null, mime: 'application/octet-stream' }
  for (const name of ['archive.zip', 'png', 'dot.', 'x.constructor']) expect(formatOf(name)).toEqual(unknown)
})
