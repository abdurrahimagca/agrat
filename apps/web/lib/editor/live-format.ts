// Shows Markdown formatted while it's being written. Markup is hidden, except where the cursor is.
import { syntaxTree } from '@codemirror/language'
import type { EditorState, Range } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from '@codemirror/view'
import { Bullet, Checkbox, Picture } from './widgets'

type SyntaxNode = ReturnType<typeof syntaxTree>['topNode']

/** The classes that lines inside these get. look.ts styles them. */
const LINE_CLASSES: Record<string, string> = {
  ATXHeading1: 'md-h1',
  ATXHeading2: 'md-h2',
  ATXHeading3: 'md-h3',
  ATXHeading4: 'md-h4',
  ATXHeading5: 'md-h4',
  ATXHeading6: 'md-h4',
  SetextHeading1: 'md-h1',
  SetextHeading2: 'md-h2',
  Blockquote: 'md-quote',
  FencedCode: 'md-code',
  CodeBlock: 'md-code',
  Table: 'md-mono',
  Frontmatter: 'md-mono',
}

/** What to do with each kind of markup. They return false to leave what's inside alone. */
const MARKUP: Record<string, (node: SyntaxNode, page: Page) => void | false> = {
  EmphasisMark: hideInside,
  StrikethroughMark: hideInside,
  CodeMark(node, page) {
    if (node.parent!.name === 'InlineCode') hideInside(node, page)
  },
  HeaderMark({ from, to, parent }, page) {
    const isAtStart = parent!.name.startsWith('ATX') && from === parent!.from
    if (isAtStart && !page.isLineTouched(from)) page.hideWithSpace(from, to)
  },
  QuoteMark({ from, to }, page) {
    if (!page.isLineTouched(from)) page.hideWithSpace(from, to)
  },
  HorizontalRule({ from, to }, page) {
    if (page.isLineTouched(from)) return
    page.styleLine(from, 'md-rule')
    page.hide(from, to)
  },
  ListMark({ from, to, parent, nextSibling }, page) {
    if (parent!.parent!.name !== 'BulletList' || page.isTouched(from, to)) return
    if (nextSibling?.name === 'Task') page.hideWithSpace(from, to)
    else page.replace(from, to, new Bullet())
  },
  TaskMarker({ from, to }, page) {
    if (!page.isTouched(from, to)) page.replace(from, to, new Checkbox(page.text(from, to) !== '[ ]'))
  },
  Link(node, page) {
    const [open, close] = node.getChildren('LinkMark')
    const hasAddress = node.getChild('URL') || node.getChild('LinkLabel') // Without one it's just text in brackets.
    if (!open || !close || !hasAddress || page.isTouched(node.from, node.to)) return
    page.hide(open.from, open.to)
    page.hide(close.from, node.to)
  },
  Image(node, page) {
    const url = node.getChild('URL')
    const src = url ? page.text(url.from, url.to) : ''
    if (!src.startsWith('https://') || page.isTouched(node.from, node.to)) return
    const alt = page.text(node.from, node.to).match(/^!\[(.*?)\]/)?.[1] ?? ''
    page.replace(node.from, node.to, new Picture(src, alt))
    return false
  },
}

/** Hides a mark such as ** unless the cursor is in the text it belongs to. */
function hideInside({ from, to, parent }: SyntaxNode, page: Page) {
  if (!page.isTouched(parent!.from, parent!.to)) page.hide(from, to)
}

/** Collects the changes to what's on the screen. */
class Page {
  readonly #found: Range<Decoration>[] = []
  readonly #state: EditorState

  constructor(private readonly view: EditorView) {
    this.#state = view.state
  }

  decorations = () => Decoration.set(this.#found, true)
  text = (from: number, to: number) => this.#state.sliceDoc(from, to)
  hide = (from: number, to: number) => this.#found.push(Decoration.replace({}).range(from, to))
  hideWithSpace = (from: number, to: number) => this.hide(from, this.text(to, to + 1) === ' ' ? to + 1 : to)
  replace = (from: number, to: number, widget: Bullet | Checkbox | Picture) =>
    this.#found.push(Decoration.replace({ widget }).range(from, to))

  styleLine = (at: number, name: string) =>
    this.#found.push(Decoration.line({ class: name }).range(this.#state.doc.lineAt(at).from))

  styleLines(from: number, to: number, name: string) {
    const { doc } = this.#state
    for (let n = doc.lineAt(from).number; n <= doc.lineAt(to).number; n++) this.styleLine(doc.line(n).from, name)
  }

  /** Whether the cursor or the selection is in this part of the text. */
  isTouched = (from: number, to: number) =>
    this.view.hasFocus && this.#state.selection.ranges.some((range) => range.from <= to && range.to >= from)

  isLineTouched(at: number) {
    const { from, to } = this.#state.doc.lineAt(at)
    return this.isTouched(from, to)
  }
}

function decorate(view: EditorView): DecorationSet {
  const page = new Page(view)
  for (const visible of view.visibleRanges) {
    syntaxTree(view.state).iterate({
      ...visible,
      enter({ name, from, to, node }) {
        const lineClass = LINE_CLASSES[name]
        if (lineClass) page.styleLines(Math.max(from, visible.from), Math.min(to, visible.to), lineClass)
        return MARKUP[name]?.(node, page)
      },
    })
  }
  return page.decorations()
}

/** Opens a link when it's clicked with Ctrl or ⌘ held. A click alone puts the cursor in it. */
function openLink(event: MouseEvent, view: EditorView) {
  if (!event.metaKey && !event.ctrlKey) return false
  const at = view.posAtCoords(event)
  let node: SyntaxNode | null = at === null ? null : syntaxTree(view.state).resolveInner(at, 1)
  while (node && node.name !== 'Link' && node.name !== 'URL') node = node.parent
  const address = node && view.state.sliceDoc(node.from, node.to).match(/https?:\/\/[^\s)>]+/)?.[0]
  if (!address) return false
  window.open(address, '_blank', 'noopener')
  return true
}

export const liveFormat = [
  ViewPlugin.fromClass(
    class {
      decorations: DecorationSet
      constructor(view: EditorView) {
        this.decorations = decorate(view)
      }
      update(update: ViewUpdate) {
        const isParsed = syntaxTree(update.startState) !== syntaxTree(update.state)
        if (update.docChanged || update.selectionSet || update.viewportChanged || update.focusChanged || isParsed) {
          this.decorations = decorate(update.view)
        }
      }
    },
    { decorations: (plugin) => plugin.decorations },
  ),
  EditorView.domEventHandlers({ mousedown: openLink }),
]
