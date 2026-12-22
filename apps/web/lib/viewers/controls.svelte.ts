export type Panel = 'contents' | 'search' | 'appearance'

const REACH = 120 // How close to the bottom the pointer brings up the bar, in pixels.

/** What shows around and over an open file: the header, the bar at the bottom and one panel or menu. */
export class Controls {
  /** The panel or menu that's open. One value, so there's never more than one. */
  open = $state<Panel | 'more' | null>(null)
  /** Whether the document has the whole window. */
  focused = $state(false)
  /** Whether a tap brought up the header and the bar. Touch screens have no pointer to do it. */
  tapped = $state(false)
  atTop = $state(false)
  atBottom = $state(false)

  readonly header = $derived(!this.focused || this.tapped || this.atTop || !!this.open)
  readonly bar = $derived((this.tapped || this.atBottom) && !this.open)

  toggle(panel: Panel) {
    this.open = this.open === panel ? null : panel
  }

  toggleFocus = () => {
    this.focused = !this.focused
    this.tapped = this.atTop = false
    this.open = null
  }

  /** Escape closes one thing at a time. */
  back = () => {
    if (this.open) this.open = null
    else if (this.focused) this.toggleFocus()
  }

  /** The pointer moved over the document. Both are in pixels, from the top. */
  point(y: number, height: number) {
    this.atBottom = height - y < REACH
  }
}
