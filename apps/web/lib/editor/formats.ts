// The formatting that the editor's menus offer, with the keys for each.
import Bold from '@lucide/svelte/icons/bold'
import Code from '@lucide/svelte/icons/code'
import Heading1 from '@lucide/svelte/icons/heading-1'
import Heading2 from '@lucide/svelte/icons/heading-2'
import Heading3 from '@lucide/svelte/icons/heading-3'
import Italic from '@lucide/svelte/icons/italic'
import Link from '@lucide/svelte/icons/link'
import List from '@lucide/svelte/icons/list'
import ListOrdered from '@lucide/svelte/icons/list-ordered'
import ListTodo from '@lucide/svelte/icons/list-todo'
import Minus from '@lucide/svelte/icons/minus'
import SquareCode from '@lucide/svelte/icons/square-code'
import Strikethrough from '@lucide/svelte/icons/strikethrough'
import Table from '@lucide/svelte/icons/table'
import TextQuote from '@lucide/svelte/icons/text-quote'
import type { StateCommand } from '@codemirror/state'
import type { Component } from 'svelte'
import { insertBlock, insertLink, toggleLines, toggleMark } from './commands'

export type Format = { label: string; icon: Component; key?: string; run: StateCommand }

/** What the selected text can look like. */
export const STYLES: Format[] = [
  { label: 'Heading 1', icon: Heading1, key: 'Mod-Alt-1', run: toggleLines(/^# $/, () => '# ') },
  { label: 'Heading 2', icon: Heading2, key: 'Mod-Alt-2', run: toggleLines(/^## $/, () => '## ') },
  { label: 'Heading 3', icon: Heading3, key: 'Mod-Alt-3', run: toggleLines(/^### $/, () => '### ') },
  { label: 'Bold', icon: Bold, key: 'Mod-b', run: toggleMark('**') },
  { label: 'Italic', icon: Italic, key: 'Mod-i', run: toggleMark('*') },
  { label: 'Strikethrough', icon: Strikethrough, key: 'Mod-Shift-x', run: toggleMark('~~') },
  { label: 'Code', icon: Code, key: 'Mod-e', run: toggleMark('`') },
]

/** What can be added to the text. */
export const INSERTS: Format[] = [
  { label: 'Link', icon: Link, key: 'Mod-k', run: insertLink },
  { label: 'Bullets', icon: List, key: 'Mod-Shift-8', run: toggleLines(/^[-*+] $/, () => '- ') },
  { label: 'Numbers', icon: ListOrdered, key: 'Mod-Shift-7', run: toggleLines(/^\d+[.)] $/, (i) => `${i + 1}. `) },
  { label: 'Tasks', icon: ListTodo, key: 'Mod-Shift-9', run: toggleLines(/^[-*+] \[[ x]\] $/i, () => '- [ ] ') },
  { label: 'Quote', icon: TextQuote, key: 'Mod-Shift-.', run: toggleLines(/^> $/, () => '> ') },
  { label: 'Code block', icon: SquareCode, run: insertBlock('```\n', '\n```') },
  { label: 'Table', icon: Table, run: insertBlock('| Name | Value |\n| --- | --- |\n| ') },
  { label: 'Divider', icon: Minus, run: insertBlock('---\n\n') },
]

const isMac = /Mac|iPhone|iPad/.test(globalThis.navigator?.platform ?? '')

/** A key as it's written on the user's keyboard: Mod-Shift-x is ⌘⇧X on a Mac and Ctrl+Shift+X elsewhere. */
export function keyLabel(key: string): string {
  const parts = key.split('-').map((part) => (part.length === 1 ? part.toUpperCase() : part))
  if (!isMac) return parts.map((part) => (part === 'Mod' ? 'Ctrl' : part)).join('+')
  const symbols: Record<string, string> = { Mod: '⌘', Shift: '⇧', Alt: '⌥' }
  return parts.map((part) => symbols[part] ?? part).join('')
}
