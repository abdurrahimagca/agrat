import { api, type Item } from './api'

const SAVE_DELAY = 2000

/** Remembers where the user is in an item. Saves every two seconds at most, and flush() saves right away. */
export function trackPosition(item: Item) {
  let waiting: ReturnType<typeof setTimeout> | undefined

  function flush() {
    if (!waiting) return
    clearTimeout(waiting)
    waiting = undefined
    const { position, progress } = item
    if (position === null || progress === null) return
    api.items[':itemId'].position
      // keepalive lets it finish after the page is closed.
      .$put({ param: { itemId: item.id }, json: { position, progress } }, { init: { keepalive: true } })
      .catch(() => {}) // The next move saves it again.
  }

  return {
    set(position: string, progress: number) {
      item.position = position
      item.progress = Math.min(1, Math.max(0, progress))
      waiting ??= setTimeout(flush, SAVE_DELAY)
    },
    flush,
  }
}
