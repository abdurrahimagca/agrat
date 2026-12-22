// Commands that add Markdown markup around the selection. Running most of them again takes it away.
import { EditorSelection, type EditorState, type StateCommand } from '@codemirror/state'

/** Puts a mark such as ** around the selection, or around the word at the cursor. */
export function toggleMark(mark: string): StateCommand {
  return ({ state, dispatch }) => {
    const change = state.changeByRange((range) => {
      const word = range.empty ? (state.wordAt(range.head) ?? range) : range
      const { from, to } = withoutEdges(state, word.from, word.to, mark[0]!)
      const before = { from: from - mark.length, to: from }
      const after = { from: to, to: to + mark.length }
      const moved = (by: number) =>
        range.empty ? EditorSelection.cursor(range.head + by) : EditorSelection.range(from + by, to + by)

      if (isMarked(state, from, to, mark)) return { changes: [before, after], range: moved(-mark.length) }
      return {
        changes: [
          { from, insert: mark },
          { from: to, insert: mark },
        ],
        range: moved(mark.length),
      }
    })
    dispatch(state.update(change, { userEvent: 'input', scrollIntoView: true }))
    return true
  }
}

/** Leaves out spaces and marks at the ends of a selection. "** word **" wouldn't be bold. */
function withoutEdges(state: EditorState, from: number, to: number, char: string) {
  const isEdge = (at: number) => [' ', '\n', char].includes(state.sliceDoc(at, at + 1))
  const start = from
  while (from < to && isEdge(from)) from++
  while (to > from && isEdge(to - 1)) to--
  return from === to ? { from: start, to: start } : { from, to }
}

function isMarked(state: EditorState, from: number, to: number, mark: string): boolean {
  const char = mark[0]!
  let count = 0 // How many of the character are on both sides.
  while (state.sliceDoc(from - count - 1, from - count) === char && state.sliceDoc(to + count, to + count + 1) === char) count++
  return mark === '*' ? count % 2 === 1 : count >= mark.length // ** is bold and *** is both.
}

const LINE_MARKUP = /^(\s*)(#{1,6} |[-*+] \[[ x]\] |[-*+] |\d+[.)] |> )?/i

/** Starts the selected lines with a marker such as "- ", in place of the one they have. */
export function toggleLines(is: RegExp, marker: (index: number) => string): StateCommand {
  return ({ state, dispatch }) => {
    const first = state.doc.lineAt(state.selection.main.from).number
    const last = state.doc.lineAt(state.selection.main.to).number
    const all = Array.from({ length: last - first + 1 }, (_, i) => state.doc.line(first + i))
    const lines = all.length === 1 ? all : all.filter((line) => line.text.trim())

    const parts = lines.map((line) => {
      const [, indent = '', markup = ''] = line.text.match(LINE_MARKUP)!
      return { from: line.from + indent.length, markup }
    })
    const remove = parts.every(({ markup }) => is.test(markup))
    const changes = state.changes(
      parts.map(({ from, markup }, i) => ({ from, to: from + markup.length, insert: remove ? '' : marker(i) })),
    )
    dispatch(state.update({ changes, selection: state.selection.map(changes, 1), userEvent: 'input', scrollIntoView: true }))
    return true
  }
}

/** Makes the selection a link and selects its address, to type over. */
export const insertLink: StateCommand = ({ state, dispatch }) => {
  const change = state.changeByRange(({ from, to }) => {
    const text = state.sliceDoc(from, to)
    const address = from + text.length + 3
    return {
      changes: { from, to, insert: `[${text}](https://)` },
      range: text ? EditorSelection.range(address, address + 'https://'.length) : EditorSelection.cursor(from + 1),
    }
  })
  dispatch(state.update(change, { userEvent: 'input', scrollIntoView: true }))
  return true
}

/** Puts a block of its own after the current line. A | in it is where the cursor goes, around the selected lines. */
export function insertBlock(before: string, after = ''): StateCommand {
  return ({ state, dispatch }) => {
    const { main } = state.selection
    const from = state.doc.lineAt(main.from)
    const to = state.doc.lineAt(main.to)
    const text = after ? state.sliceDoc(from.from, to.to) : ''
    const start = after ? from.from : to.to
    const above = state.sliceDoc(0, start)
    const gap = !above || above.endsWith('\n\n') ? '' : above.endsWith('\n') ? '\n' : '\n\n'
    const insert = gap + before + text + after
    dispatch(
      state.update({
        changes: { from: start, to: to.to, insert },
        selection: { anchor: start + gap.length + before.length + text.length },
        userEvent: 'input',
        scrollIntoView: true,
      }),
    )
    return true
  }
}
