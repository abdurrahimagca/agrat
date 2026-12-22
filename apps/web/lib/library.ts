import { createContext } from 'svelte'
import type { Destination, Item } from './api'

/** The items of the open space, for anything inside the library that needs more than its own item. */
export const [getItems, setItems] = createContext<() => Item[]>()

/** Closes the open file. Small screens show the list or a file, not both. */
export const [getClose, setClose] = createContext<() => void>()

/** The folders an item is in, from the inside out. */
export function foldersAround(items: Item[], parentId: string | null): Item[] {
  const folder = items.find((item) => item.id === parentId)
  return folder ? [folder, ...foldersAround(items, folder.parent_id)] : []
}

type Area = Destination['area']
export const AREAS: { area: Area; name: string }[] = [
  { area: 'inbox', name: 'Inbox' },
  { area: 'library', name: 'Library' },
]

/** Everywhere something new can go: both areas and all their folders, as paths like "Library / Poems". */
export function placesIn(items: Item[]): { area: Area; parent_id: string | null; path: string }[] {
  const inside = (area: Area, parent_id: string | null, path: string): ReturnType<typeof placesIn> => [
    { area, parent_id, path },
    ...items
      .filter((item) => item.kind === 'folder' && item.area === area && item.parent_id === parent_id)
      .flatMap((folder) => inside(area, folder.id, `${path} / ${folder.name}`)),
  ]
  return AREAS.flatMap(({ area, name }) => inside(area, null, name))
}
