import type { EditorView, Panel } from '@codemirror/view'
import { flushSync, mount, unmount } from 'svelte'
import Find from './Find.svelte'

/** Puts Find.svelte in the place of CodeMirror's own search panel. */
export function findPanel(view: EditorView): Panel {
  const dom = document.createElement('div')
  const find = mount(Find, { target: dom, props: { view } })
  return {
    dom,
    top: true,
    mount() {
      flushSync() // Fills in the field, so its text can be selected.
      const field = dom.querySelector('input')!
      field.focus()
      field.select()
    },
    destroy: () => void unmount(find),
  }
}
