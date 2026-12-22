import type { View } from 'foliate-js/view.js'
import { settings } from './settings.svelte'

/** Calls move() in every frame with how far to scroll. Returns a function that stops it. */
export function scrollSteadily(move: (distance: number) => void | Promise<unknown>): () => void {
  let frame = 0
  let last = performance.now()
  let owed = 0 // Screens can't show part of a pixel, so it's saved up.

  async function step(now: number) {
    owed += (settings.current.scroll_speed * (now - last)) / 1000
    last = now
    const distance = Math.floor(owed * devicePixelRatio) / devicePixelRatio
    owed -= distance
    await move(distance)
    frame = frame && requestAnimationFrame(step)
  }

  frame = requestAnimationFrame(step)
  return () => {
    cancelAnimationFrame(frame)
    frame = 0
  }
}

/** Scrolls a book by itself, on through its chapters. */
export function scrollBook(view: View): () => void {
  const { renderer } = view
  let sinceAnchor = 0

  return scrollSteadily((distance) => {
    const atEnd = renderer.start + renderer.size >= renderer.viewSize - 1
    // scrollBy() can't go further than a page from where next() last left it.
    if (atEnd || sinceAnchor > renderer.size / 2) {
      sinceAnchor = 0
      return atEnd ? view.next() : view.next(1)
    }
    if (distance) renderer.scrollBy(distance, distance)
    sinceAnchor += distance
  })
}
