// What's shown in place of some Markdown markup.
import { WidgetType, type EditorView } from '@codemirror/view'

export class Bullet extends WidgetType {
  eq() {
    return true
  }
  toDOM() {
    const bullet = document.createElement('span')
    bullet.textContent = '•'
    return bullet
  }
}

/** A task's checkbox. Clicking it changes the [ ] in the text. */
export class Checkbox extends WidgetType {
  constructor(private readonly checked: boolean) {
    super()
  }
  eq(other: Checkbox) {
    return other.checked === this.checked
  }
  toDOM(view: EditorView) {
    const box = document.createElement('input')
    box.type = 'checkbox'
    box.className = 'md-checkbox'
    box.checked = this.checked
    box.onclick = () => {
      const from = view.posAtDOM(box) + 1
      view.dispatch({ changes: { from, to: from + 1, insert: this.checked ? ' ' : 'x' }, userEvent: 'input' })
    }
    return box
  }
  ignoreEvent() {
    return true
  }
}

export class Picture extends WidgetType {
  constructor(
    private readonly src: string,
    private readonly alt: string,
  ) {
    super()
  }
  eq(other: Picture) {
    return other.src === this.src && other.alt === this.alt
  }
  toDOM(view: EditorView) {
    const image = document.createElement('img')
    image.className = 'md-image'
    image.src = this.src
    image.alt = this.alt
    image.onload = () => view.requestMeasure()
    return image
  }
}
