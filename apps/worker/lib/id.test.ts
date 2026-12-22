import { expect, test } from 'vitest'
import { uuidv7 } from './id'

test('ids are valid UUIDv7s that start with the time', () => {
  // The example time from RFC 9562.
  expect(uuidv7(0x017f22e279b0)).toMatch(/^017f22e2-79b0-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
})

test('ids sort by time and do not repeat', () => {
  expect(uuidv7(1000) < uuidv7(1001)).toBe(true)
  expect(uuidv7(1000)).not.toBe(uuidv7(1000))
})
