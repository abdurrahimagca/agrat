import { createContext } from 'svelte'
import type { Item } from './api'

/** The items of the open space, for anything inside the library that needs more than its own item. */
export const [getItems, setItems] = createContext<() => Item[]>()
