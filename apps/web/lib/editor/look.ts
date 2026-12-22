// How the editor looks. Colors, fonts and sizes are the reading settings, which Editor.svelte sets as variables.
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { EditorView } from '@codemirror/view'
import { tags } from '@lezer/highlight'

const faint = 'color-mix(in srgb, var(--text) 50%, transparent)'
const fill = 'color-mix(in srgb, var(--text) 7%, transparent)'
const edge = 'color-mix(in srgb, var(--text) 25%, transparent)'
const mono = { fontFamily: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace', fontSize: '0.9em' }
const heading = (size: string) => ({ fontSize: size, fontWeight: '700', lineHeight: '1.3' })

const theme = EditorView.theme({
  '&': { height: '100%', color: 'var(--text)', fontSize: 'var(--size)', fontWeight: 'var(--weight)' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': {
    justifyContent: 'center',
    fontFamily: 'var(--family)',
    lineHeight: 'var(--line-height)',
    letterSpacing: 'var(--letter-spacing)',
  },
  '.cm-content': { flex: '0 1 var(--width)', minWidth: '0', padding: 'var(--margin) 0' },
  '.cm-content.typewriter': { paddingBlock: '45vh' },
  '.cm-line': { padding: '0 calc(var(--size) / 2)' },
  '.cm-cursor': { borderLeft: '2px solid var(--link)' },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground': {
    background: 'color-mix(in srgb, var(--link) 25%, transparent)',
  },
  '.cm-gutters': { background: 'none', border: '0', color: faint, ...mono },
  '.cm-searchMatch': { background: 'color-mix(in srgb, var(--link) 25%, transparent)' },
  '.cm-searchMatch-selected': { background: 'color-mix(in srgb, var(--link) 50%, transparent)' },
  '.cm-panels': { background: 'none', color: 'inherit', border: '0', zIndex: 'auto' },
  '.faded': { opacity: '0.35' },

  '.md-h1': heading('1.8em'),
  '.md-h2': heading('1.45em'),
  '.md-h3': heading('1.2em'),
  '.md-h4': heading('1em'),
  '.md-quote': { borderLeft: `3px solid ${edge}`, paddingLeft: 'var(--size)' },
  '.md-code': { background: fill, ...mono },
  '.md-mono': mono,
  '.md-rule': { position: 'relative' },
  '.md-rule::after': { content: '""', position: 'absolute', inset: '50% 0 auto', borderTop: `1px solid ${edge}` },
  '.md-checkbox': { width: '1em', height: '1em', accentColor: 'var(--link)', verticalAlign: '-0.1em' },
  '.md-image': { maxWidth: '100%', verticalAlign: 'bottom' },
})

const highlight = HighlightStyle.define([
  { tag: tags.strong, fontWeight: '700' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.strikethrough, textDecoration: 'line-through' },
  { tag: tags.link, color: 'var(--link)', textDecoration: 'underline' },
  { tag: tags.url, color: 'var(--link)' },
  { tag: tags.monospace, ...mono },
  { tag: [tags.processingInstruction, tags.meta, tags.comment], color: faint },
])

export const look = [theme, syntaxHighlighting(highlight)]
