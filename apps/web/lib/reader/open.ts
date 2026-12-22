import { contentUrl, type Item } from '../api'
import { htmlBook } from './html-book'
import { chaptersOf, decodeText } from './text'

/** Downloads a file and opens it as a book. */
export async function openBook(item: Item) {
  const response = await fetch(contentUrl(item.id))
  if (!response.ok) throw new Error(`download failed with status ${response.status}`)

  if (item.format === 'txt') return htmlBook(chaptersOf(decodeText(await response.arrayBuffer())))
  const { makeBook } = await import('foliate-js/view.js')
  return makeBook(new File([await response.blob()], item.name)) // It looks at the name to tell some formats apart.
}
