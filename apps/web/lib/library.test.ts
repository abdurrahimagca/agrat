import { expect, test } from 'bun:test'
import type { Item } from './api'
import { foldersAround, placesIn } from './library'

const folder = (id: string, name: string, area: Item['area'], parent_id: string | null = null) =>
  ({ id, name, area, parent_id, kind: 'folder' }) as Item
const items = [
  folder('poems', 'Poems', 'library'),
  folder('old', 'Old', 'library', 'poems'),
  folder('today', 'Today', 'inbox'),
  { ...folder('file', 'A file', 'library', 'old'), kind: 'file' } as Item,
]

test('new things can go in both areas and every folder, by path', () => {
  expect(placesIn(items).map((place) => place.path)).toEqual([
    'Inbox',
    'Inbox / Today',
    'Library',
    'Library / Poems',
    'Library / Poems / Old',
  ])
})

test('the folders around an item, from the inside out', () => {
  expect(foldersAround(items, 'old').map((item) => item.id)).toEqual(['old', 'poems'])
  expect(foldersAround(items, null)).toEqual([])
})
