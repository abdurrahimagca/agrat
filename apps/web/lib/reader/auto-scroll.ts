import type { View } from 'foliate-js/view.js'

/** Scrolls the text by itself, at speed() pixels per second. Returns a function that stops it. */
export function autoScroll(view: View, speed: () => number): () => void {
  let frame = 0
  let last = performance.now()
  let owed = 0 // Screens can't show part of a pixel, so it's saved up.
  let sinceAnchor = 0

  async function step(now: number) {
    owed += (speed() * (now - last)) / 1000
    last = now
    const distance = Math.floor(owed * devicePixelRatio) / devicePixelRatio
    owed -= distance

    const { renderer } = view
    const atEnd = renderer.start + renderer.size >= renderer.viewSize - 1
    if (atEnd) await view.next() // Goes on to the next chapter.
    else if (sinceAnchor > renderer.size / 2) {
      await view.next(1) // scrollBy() can't go further than a page from where next() last left it.
      sinceAnchor = 0
    } else if (distance) {
      renderer.scrollBy(distance, distance)
      sinceAnchor += distance
    }
    if (atEnd) sinceAnchor = 0
    frame = frame && requestAnimationFrame(step)
  }

  frame = requestAnimationFrame(step)
  return () => {
    cancelAnimationFrame(frame)
    frame = 0
  }
}
