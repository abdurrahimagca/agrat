import { expect, test } from 'bun:test'
import { formatOf, parseCSV, rowWindow } from '../apps/web/src/lib/Formats/documents'

test('format detection', () => {
  expect(formatOf({ format: null, name: 'table.CSV' })).toBe('csv')
  expect(formatOf({ format: 'image/jpeg', name: 'Photo' })).toBe('image')
})
test('quoted cells and line breaks are preserved', () => {
  expect(parseCSV('"a,b",z\r\n"c\nd",')).toEqual([['a,b','z'], ['c\nd','']])
  expect(() => parseCSV('"unclosed')).toThrow()
})
test('bounded CSV window includes partially visible rows', () => {
  expect(rowWindow(401, 80, 100000, 40)).toEqual({start: 6, end: 17})
  expect(rowWindow(0, 80, 1, 40)).toEqual({start: 0, end: 1})
})
