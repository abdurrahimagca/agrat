// Clicks, keys, the wheel and the pointer, both on the page and inside the frames that hold the book.
// Events in a frame don't reach the page around it, so every loaded chapter has to be listened to.

export type ReaderInput = {
  /** A click or a tap on the left or right edge, or anywhere between them. */
  ontap: (side: 'left' | 'middle' | 'right', byTouch: boolean) => void
  onkey: (e: KeyboardEvent) => void
  onwheel: (e: WheelEvent) => void
  /** How far down the reading area the pointer is, in pixels. */
  onpointer: (y: number, byTouch: boolean) => void
}

const EDGE = 0.2 // How much of the width each edge takes.
const STILL = 10 // A finger that moves fewer pixels than this is tapping.

export function listen(target: Document | HTMLElement, area: HTMLElement, input: ReaderInput) {
  const options = { passive: true } as const
  const on = target.addEventListener.bind(target) as Document['addEventListener']
  let byTouch = false // Not every browser says it in the click.
  on('pointerdown', (e) => (byTouch = e.pointerType === 'touch'), options)
  on('click', (e) => {
    if (e.detail > 1 || isInteractive(e.target) || hasSelection(target)) return
    const { x } = place(e, area)
    input.ontap(x < EDGE ? 'left' : x > 1 - EDGE ? 'right' : 'middle', byTouch)
  })
  on('pointermove', (e) => input.onpointer(place(e, area).y, e.pointerType === 'touch'), options)
  on('wheel', input.onwheel, options)
  // Outside a frame, the window hears the keys.
  if (target.nodeType === Node.DOCUMENT_NODE) on('keydown', input.onkey)
}

/** Does what a key is for, unless it's meant for something else, like a field, a menu or a dialog. */
export function press(e: KeyboardEvent, keys: Record<string, () => void>) {
  const isEscape = e.key === 'Escape'
  const isIn = (selector: string) => !!(e.target as Element).closest?.(selector)
  if (e.ctrlKey || e.metaKey || e.altKey || isIn('[role=dialog], [role=menu]')) return
  // A tooltip takes Escape for itself, but it's still meant for the panel or the focus mode below it.
  if (!isEscape && (e.defaultPrevented || isIn('input, select'))) return
  if (e.key === ' ' && isIn('button, a, summary')) return
  const action = keys[e.key === ' ' && e.shiftKey ? 'Shift ' : e.key]
  if (!action) return
  e.preventDefault()
  action()
}

/**
 * In pages, foliate-js settles on the nearest page after every touch. After a tap, that can undo the page turn, so it
 * only hears of touches that move.
 */
export function hideTaps(target: Document | HTMLElement, inPages: () => boolean) {
  const on = target.addEventListener.bind(target) as Document['addEventListener']
  let start: Touch | undefined
  let isTap = false

  const begin = (e: TouchEvent) => {
    start = e.touches[0]
    isTap = inPages() && e.touches.length === 1
  }
  const move = (e: TouchEvent) => {
    const now = e.touches[0]
    if (!isTap || !start || !now) return
    isTap = Math.hypot(now.screenX - start.screenX, now.screenY - start.screenY) < STILL
    if (!isTap) return
    e.preventDefault()
    e.stopPropagation()
  }
  const end = (e: TouchEvent) => isTap && e.stopPropagation()

  on('touchstart', begin, { capture: true, passive: true })
  on('touchmove', move, { capture: true, passive: false })
  on('touchend', end, { capture: true })
}

const isInteractive = (target: EventTarget | null) => !!(target as Element | null)?.closest?.('a[href], audio, video')

const hasSelection = (target: Document | HTMLElement) =>
  ('getSelection' in target ? target : target.ownerDocument).getSelection()?.type === 'Range'

/** Where an event is in the reading area: x as a fraction of the width, y in pixels. */
function place(e: MouseEvent, area: HTMLElement) {
  const box = area.getBoundingClientRect()
  const frame = e.view?.frameElement as HTMLElement | null | undefined
  const frameBox = frame?.getBoundingClientRect()
  const scale = frame && frameBox ? frameBox.width / frame.clientWidth : 1
  const x = (frameBox?.left ?? 0) + e.clientX * scale
  const y = (frameBox?.top ?? 0) + e.clientY * scale
  return { x: (x - box.left) / box.width, y: y - box.top }
}
