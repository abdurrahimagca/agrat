// The two ways to concentrate on what's being written.
import { EditorState, type Text } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from '@codemirror/view'

const faded = Decoration.line({ class: 'faded' })

/** The first and last line of the paragraph around a line. Paragraphs are separated by empty lines. */
function paragraphAt(doc: Text, number: number): [first: number, last: number] {
  const isEmpty = (n: number) => !doc.line(n).text.trim()
  let first = number
  let last = number
  if (isEmpty(number)) return [first, last]
  while (first > 1 && !isEmpty(first - 1)) first--
  while (last < doc.lines && !isEmpty(last + 1)) last++
  return [first, last]
}

function fade(view: EditorView): DecorationSet {
  const { doc, selection } = view.state
  const [first, last] = paragraphAt(doc, doc.lineAt(selection.main.head).number)
  const lines = view.visibleRanges.flatMap(({ from, to }) => {
    const top = doc.lineAt(from).number
    return Array.from({ length: doc.lineAt(to).number - top + 1 }, (_, i) => top + i)
  })
  return Decoration.set(
    [...new Set(lines)].filter((n) => n < first || n > last).map((n) => faded.range(doc.line(n).from)),
  )
}

/** Fades everything but the paragraph with the cursor. */
export const dim = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet
    constructor(view: EditorView) {
      this.decorations = fade(view)
    }
    update(update: ViewUpdate) {
      if (update.docChanged || update.selectionSet || update.viewportChanged) this.decorations = fade(update.view)
    }
  },
  { decorations: (plugin) => plugin.decorations },
)

/** Keeps the line with the cursor in the middle, like the paper in a typewriter. Clicking doesn't move the text. */
export const typewriter = [
  EditorState.transactionExtender.of((transaction) => {
    if (!transaction.selection && !transaction.docChanged) return null
    if (transaction.isUserEvent('select.pointer')) return null
    return { effects: EditorView.scrollIntoView(transaction.newSelection.main.head, { y: 'center' }) }
  }),
  EditorView.contentAttributes.of({ class: 'typewriter' }), // Room for the first and last lines to reach the middle.
]
