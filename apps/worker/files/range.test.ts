import { expect, test } from 'vitest'
import { parseRange } from './range'

test.each([
  ['bytes=0-9', { offset: 0, length: 10 }],
  ['bytes=90-', { offset: 90, length: 10 }],
  ['bytes=-10', { offset: 90, length: 10 }],
  ['bytes=-500', { offset: 0, length: 100 }],
  ['bytes=95-500', { offset: 95, length: 5 }],
  ['bytes=100-', 'invalid'],
  ['bytes=9-0', 'invalid'],
  ['bytes=-0', 'invalid'],
  [undefined, null],
  ['bytes=-', null],
  ['bytes=0-1,5-6', null],
  ['lines=0-9', null],
])('%s of a 100 byte file', (header, expected) => {
  expect(parseRange(header, 100)).toEqual(expected)
})
