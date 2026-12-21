import { expect, test } from 'bun:test'
import { locate, type TextAnchor } from '../src/lib/anchors'

const anchor: TextAnchor = {kind:'md', start:4, end:9, quote:'world', prefix:'the ', suffix:'!' }
test('re-anchor a selection shifted by an edit using its surrounding text', () => {
  expect(locate('the world!',anchor)).toBe(4)
  expect(locate('world, then the world!',anchor)).toBe(16)
  expect(locate('hello world',anchor)).toBe(6)
})
test('missing or ambiguous passages are orphaned', () => {
  expect(locate('hello',anchor)).toBeNull()
  expect(locate('world world',anchor)).toBeNull()
})
