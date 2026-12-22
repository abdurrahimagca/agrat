import { expect, test } from 'bun:test'
import { EditorState, type StateCommand } from '@codemirror/state'
import { insertBlock, insertLink, toggleLines, toggleMark } from './commands'

/** Runs a command on text where [ and ] are the ends of the selection, or | is the cursor. Returns the same kind of text. */
function run(command: StateCommand, marked: string) {
  const anchor = marked.search(/[[|]/)
  const doc = marked.replace(/[[\]|]/g, '')
  const head = marked.includes('|') ? anchor : marked.indexOf(']') - 1
  let state = EditorState.create({ doc, selection: { anchor, head } })
  command({ state, dispatch: (transaction) => (state = transaction.state) })
  const { from, to, empty } = state.selection.main
  const text = state.doc.toString()
  return text.slice(0, from) + (empty ? '|' : `[${text.slice(from, to)}]`) + text.slice(to)
}

const bold = toggleMark('**')
const italic = toggleMark('*')

test('marks go around the selection and come off again', () => {
  expect(run(bold, 'a [word] here')).toBe('a **[word]** here')
  expect(run(bold, 'a **[word]** here')).toBe('a [word] here')
  expect(run(bold, 'a [**word**] here')).toBe('a [word] here')
  expect(run(bold, 'a [word ]here')).toBe('a **[word]** here')
})

test('without a selection, the word at the cursor is marked', () => {
  expect(run(bold, 'a wo|rd here')).toBe('a **wo|rd** here')
  expect(run(bold, 'a **wo|rd** here')).toBe('a wo|rd here')
  expect(run(bold, '|')).toBe('**|**')
})

test('bold and italic can be combined', () => {
  expect(run(italic, '**[word]**')).toBe('***[word]***')
  expect(run(italic, '***[word]***')).toBe('**[word]**')
  expect(run(bold, '***[word]***')).toBe('*[word]*')
  expect(run(bold, '*[word]*')).toBe('***[word]***')
})

test('line markers are added, replaced and removed', () => {
  const heading = (n: number) => toggleLines(new RegExp(`^#{${n}} $`), () => `${'#'.repeat(n)} `)
  const numbers = toggleLines(/^\d+[.)] $/, (i) => `${i + 1}. `)
  expect(run(heading(2), 'Ti|tle')).toBe('## Ti|tle')
  expect(run(heading(1), '## Ti|tle')).toBe('# Ti|tle')
  expect(run(heading(1), '# Ti|tle')).toBe('Ti|tle')
  expect(run(numbers, '[- a\n\n- b]')).toBe('[1. a\n\n2. b]')
  expect(run(numbers, '[1. a\n2. b]')).toBe('[a\nb]')
})

test('links and blocks', () => {
  expect(run(insertBlock('---\n'), 'a|\nb')).toBe('a\n\n---\n|\nb')
  expect(run(insertBlock('```\n', '\n```'), '[a\nb]')).toBe('```\na\nb|\n```')
  let state = EditorState.create({ doc: 'see this', selection: { anchor: 4, head: 8 } })
  insertLink({ state, dispatch: (transaction) => (state = transaction.state) })
  expect(state.doc.toString()).toBe('see [this](https://)')
  expect(state.sliceDoc(state.selection.main.from, state.selection.main.to)).toBe('https://')
})
