import { expect, test } from 'bun:test'
import { chaptersOf, decodeText, unixLines } from './text'

const bytes = (...values: number[]) => new Uint8Array(values).buffer

test('chapters start at headings, in English and Turkish', () => {
  const titles = (text: string) => chaptersOf(text).map((c) => c.title)
  expect(titles('Chapter 1\n\nIt began.\n\nCHAPTER TWO: The Sea\n\nIt went on.')).toEqual(['Chapter 1', 'CHAPTER TWO: The Sea'])
  expect(titles('Önsöz\nMerhaba.\nBirinci Bölüm\nDevam.\nBölüm 2\nSon.')).toEqual(['Önsöz', 'Birinci Bölüm', 'Bölüm 2'])
  expect(titles('A foreword without a heading.\n\nPart II\n\nText.')).toEqual([null, 'Part II'])
  expect(titles('Part of me wanted to stay.\n\nIntroductions were made.')).toEqual([null])
})

test('lines wrapped by hand are joined, and other lines are paragraphs', () => {
  const wrapped = 'It was a bright cold day in April, and the clocks were\nstriking thirteen, and he slipped quickly through the\nglass doors.\n\nThe hallway smelt.'
  expect(chaptersOf(wrapped)[0]!.html.match(/<p>/g)).toHaveLength(2)
  expect(chaptersOf('Milk\nEggs\nBread')[0]!.html).toBe('<p>Milk</p><p>Eggs</p><p>Bread</p>')
})

test('markup in the text is shown, not run', () => {
  expect(chaptersOf('<script>x</script> & more')[0]!.html).toBe('<p>&lt;script>x&lt;/script> &amp; more</p>')
})

test('a long text without headings is split', () => {
  const chapters = chaptersOf(Array(3000).fill('A line that is about fifty characters long, or so.').join('\n'))
  expect(chapters.length).toBeGreaterThan(1)
  expect(chapters.every((c) => c.title === null)).toBe(true)
})

test('text is read as UTF-8, UTF-16 or Windows Turkish', () => {
  expect(decodeText(new TextEncoder().encode('ışık').buffer)).toBe('ışık')
  expect(decodeText(bytes(0xfd, 0xfe, 0xfd, 0x6b))).toBe('ışık')
  expect(decodeText(bytes(0xff, 0xfe, 0x31, 0x01))).toBe('ı')
})

test('lines end the same way, whichever system they came from', () => {
  expect(unixLines('a\r\nb\rc\nd')).toBe('a\nb\nc\nd')
})
