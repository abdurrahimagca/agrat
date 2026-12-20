import { expect, test } from 'bun:test'
import { BitmapCache, density } from '../apps/web/src/lib/Readers/cache'

test('DPR is capped both by pixel count and by the longest edge', () => {
  expect(density(200, 500, 3)).toBe(3)
  expect(density(2000, 2000, 3)).toBe(1)
  expect(density(8192, 5, 4)).toBe(1)
})

test('bitmap eviction closes only the least recently used entries', () => {
  const closed: string[] = []
  const bitmap = (key: string) => ({ width: 3, height: 2, close() { closed.push(key) } }) as ImageBitmap
  const cache = new BitmapCache(12)
  cache.set('a', bitmap('a'))
  cache.set('b', bitmap('b'))
  cache.get('a')
  cache.set('c', bitmap('c'))
  expect(closed).toEqual(['b'])
  cache.set('a', bitmap('a2'))
  cache.clear()
  expect(closed).toEqual(['b', 'a', 'c', 'a2'])
})
