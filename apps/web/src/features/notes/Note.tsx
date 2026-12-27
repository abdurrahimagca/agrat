import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TextSelection } from 'prosemirror-state'
import type { EditorView } from 'prosemirror-view'
import { Alert } from '@/components/Alert'
import { Button } from '@/components/Button'
import { useOpenAccount } from '@/features/auth/device'
import type { Entry } from '@/features/files/entries'
import { edits, openNote } from '@/features/files/storage'
import { createEditor, type Editor } from './editor'
import { gap, type Layout } from './pages'
import { mark, type MarkName } from './schema'
import { Title } from './Title'
import { Insert, Toolbar } from './Toolbar'
import './Note.css'

type Props = { file: Entry, rename: (name: string) => Promise<void> }

/** What's next to the text, from the top left of the first page. */
type Tools = { toolbar?: { left: number, top: number, active: MarkName[] }, insert?: number }

const touch = window.matchMedia('(pointer: coarse)')
const toolbarWidth = 170
const toolbarHeight = 50

function toolsFor(view: EditorView, article: HTMLElement): Tools {
  const { selection, doc } = view.state
  const page = article.getBoundingClientRect()
  if (selection.empty) {
    const { parent, depth } = selection.$from
    if (!depth || parent.content.size || parent.attrs.kind !== 'text') return {}
    const { top, bottom } = view.coordsAtPos(selection.from)
    return { insert: (top + bottom) / 2 - page.top }
  }
  if (!doc.textBetween(selection.from, selection.to)) return {}
  const start = view.coordsAtPos(selection.from, 1)
  const end = view.coordsAtPos(selection.to, -1)
  const above = start.top - page.top - toolbarHeight - 6
  // Phones and tablets show their own menu above the selection.
  const top = touch.matches || above < 0 ? end.bottom - page.top + 6 : above
  const left = Math.max(0, Math.min(start.left - page.left, page.width - toolbarWidth))
  const active = (['bold', 'italic', 'highlight'] as const)
    .filter(name => doc.rangeHasMark(selection.from, selection.to, mark(name).type))
  return { toolbar: { left, top, active } }
}

export default function Note({ file, rename }: Props) {
  const { t, i18n } = useTranslation(['notes', 'files'])
  const account = useOpenAccount()!
  const article = useRef<HTMLElement>(null)
  const mount = useRef<HTMLDivElement>(null)
  const name = useRef(file.name)
  name.current = file.name
  const [editor, setEditor] = useState<Editor>()
  const [status, setStatus] = useState<'loading' | 'saved' | 'saving' | 'loadFailed' | 'saveFailed'>('loading')
  const [layout, setLayout] = useState<Layout>({ pages: 1, pageHeight: 0 })
  const [tools, setTools] = useState<Tools>({})
  const [focused, setFocused] = useState(false)
  const [menu, setMenu] = useState(false)
  // Opened again when another history replaced this one.
  const [attempt, setAttempt] = useState(0)
  const save = useRef(async () => {})

  useEffect(() => {
    let closed = false
    let stop = () => { closed = true }

    async function open() {
      const note = await openNote(account, file.id)
      if (closed) return note.close()
      let dirty = false
      let saving = false
      // Another device or tab stored something that isn't shown yet.
      let behind = false

      async function refresh() {
        // Replacing text would break an input method.
        if (editor.view.composing) {
          behind = true
          return
        }
        behind = false
        const isCurrent = await note.refresh()
        if (closed) return
        if (isCurrent) editor.render()
        // With unsaved edits, saving them finds out and makes a copy.
        else if (!dirty && !saving) setAttempt(attempt => attempt + 1)
      }

      // One at a time. Whatever is typed meanwhile goes with the next.
      save.current = async () => {
        dirty = true
        if (saving) return
        saving = true
        if (!closed) setStatus('saving')
        try {
          while (dirty) {
            dirty = false
            const result = await note.save()
            if (result === 'merged') await refresh()
            if (result !== 'conflict' && result !== 'deleted') continue
            // No more typing into a note that can't be saved.
            if (!closed) editor.view.setProps({ editable: () => false })
            if (result === 'deleted') await note.saveCopy(name.current, 'kept')
            else await note.saveCopy(`${name.current} ${t('files:conflictCopy')}`, 'conflict')
            dirty = false
            if (!closed) setAttempt(attempt => attempt + 1)
          }
          if (!closed) setStatus('saved')
        } catch {
          dirty = true
          if (!closed) setStatus('saveFailed')
        } finally {
          saving = false
          if (closed) note.close()
        }
      }

      const editor = createEditor({
        note,
        mount: mount.current!,
        article: article.current!,
        texts: { label: t('files:noteText'), placeholder: t('files:write'), done: t('done') },
        onEdit: () => void save.current(),
        onUpdate: view => setTools(toolsFor(view, article.current!)),
        onLayout: layout => {
          setLayout(layout)
          setTools(toolsFor(editor.view, article.current!))
        },
      })
      setEditor(editor)
      setStatus('saved')

      const received = (event: Event) => {
        if ((event as CustomEvent).detail === file.id) void refresh().catch(() => {})
      }
      const composed = () => setTimeout(() => { if (behind && !closed) void refresh().catch(() => {}) })
      edits.addEventListener('received', received)
      editor.view.dom.addEventListener('compositionend', composed)
      stop = () => {
        closed = true
        edits.removeEventListener('received', received)
        editor.destroy()
        setEditor(undefined)
        if (!saving) note.close()
      }
    }

    setStatus('loading')
    open().catch(() => { if (!closed) setStatus('loadFailed') })
    return () => stop()
  }, [account, file.id, attempt, i18n.language])

  useEffect(() => {
    if (status !== 'saving' && status !== 'saveFailed') return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [status])

  const { pages, pageHeight } = layout
  const { toolbar, insert } = tools
  return <article ref={article} className="note" aria-busy={status === 'saving' || status === 'loading'}
    style={pageHeight ? { height: pages * (pageHeight + gap) - gap } : undefined}
    onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
    onMouseDown={event => {
      // Below the text, the caret goes to its end.
      if (event.target !== event.currentTarget || !editor) return
      event.preventDefault()
      const { state } = editor.view
      editor.run((_, dispatch) => { dispatch?.(state.tr.setSelection(TextSelection.atEnd(state.doc))); return true })
    }}>
    {Array.from({ length: pages }, (_, page) => <div key={page} className="sheet" aria-hidden
      style={pageHeight ? { top: page * (pageHeight + gap), height: pageHeight } : { inset: 0 }} />)}
    <Title name={file.name} rename={rename} leave={() => editor?.run((_, dispatch) => {
      const { state } = editor.view
      dispatch?.(state.tr.setSelection(TextSelection.atStart(state.doc)))
      return true
    })} />
    <div ref={mount} />
    {(status === 'loadFailed' || status === 'saveFailed') && <div className="note-problem">
      <Alert>{t(`files:${status}`)}</Alert>
      {status === 'saveFailed' && <Button onClick={() => void save.current()}>{t('files:retrySave')}</Button>}
    </div>}
    {editor && toolbar && (focused || menu) && <div className="note-tools popup" style={toolbar && { left: toolbar.left, top: toolbar.top }}>
      <Toolbar editor={editor} onMenu={setMenu} active={toolbar.active} />
    </div>}
    {editor && insert !== undefined && <div className="note-insert" style={{ top: insert }}>
      <Insert editor={editor} onMenu={setMenu} />
    </div>}
  </article>
}
