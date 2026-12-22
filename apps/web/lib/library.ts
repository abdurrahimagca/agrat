import { createContext } from 'svelte'
import type { Item } from './api'

/** The items of the open space, for anything inside the library that needs more than its own item. */
export const [getItems, setItems] = createContext<() => Item[]>()

/** Goes back to the list of files. Small screens show the list or a file, not both. */
export const [getClose, setClose] = createContext<() => void>()
