import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { yamlFrontmatter } from '@codemirror/lang-yaml'
import { search, searchKeymap } from '@codemirror/search'
import { Compartment, type Extension } from '@codemirror/state'
import { drawSelection, dropCursor, EditorView, keymap, lineNumbers } from '@codemirror/view'
import type { ReaderSettings } from '../api'
import { findPanel } from './find-panel'
import { dim, typewriter } from './focus'
import { INSERTS, STYLES } from './formats'
import { liveFormat } from './live-format'
import { look } from './look'

/** The part of the editor that follows the settings. */
export const optional = new Compartment()

export const optionalExtensions = (settings: Required<ReaderSettings>, isMarkdown: boolean): Extension => [
  settings.live_format && isMarkdown ? liveFormat : [],
  settings.line_numbers ? lineNumbers() : [],
  settings.dim ? dim : [],
  settings.typewriter ? typewriter : [],
  EditorView.contentAttributes.of({ spellcheck: String(settings.spellcheck), autocapitalize: 'sentences' }),
]

const markdownExtensions = [
  yamlFrontmatter({ content: markdown({ base: markdownLanguage, completeHTMLTags: false }) }),
  keymap.of([...STYLES, ...INSERTS].flatMap(({ key, run }) => (key ? [{ key, run, preventDefault: true }] : []))),
]

export const baseExtensions = (isMarkdown: boolean): Extension => [
  isMarkdown ? markdownExtensions : [], // Before the defaults, because they use some of the same keys.
  keymap.of([...searchKeymap, ...historyKeymap, ...defaultKeymap, indentWithTab]),
  history(),
  search({ top: true, createPanel: findPanel }),
  drawSelection(),
  dropCursor(),
  EditorView.lineWrapping,
  look,
]
