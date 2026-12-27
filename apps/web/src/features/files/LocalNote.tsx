import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert } from '@/components/Alert'
import { Button } from '@/components/Button'
import { useOpenAccount } from '@/features/auth/device'
import type { Entry } from './entries'
import { edits, openNote } from './storage'

type Note = Awaited<ReturnType<typeof openNote>>

/** Shows a merged note without moving the caret to another place in the text. */
function show(editor: HTMLTextAreaElement, note: Note, previous?: Note) {
  if (editor.value === note.text) return
  const { selectionStart, selectionEnd, selectionDirection, scrollTop } = editor
  editor.value = note.text
  if (!previous || document.activeElement !== editor) return
  editor.setSelectionRange(note.caretFrom(previous.doc, selectionStart),
    note.caretFrom(previous.doc, selectionEnd), selectionDirection)
  editor.scrollTop = scrollTop
}

export function LocalNote({ file }: { file: Entry }) {
  const { t } = useTranslation('files')
  const account = useOpenAccount()!
  const [text, setText] = useState<string>()
  const [status, setStatus] = useState<'loading' | 'saved' | 'saving' | 'loadFailed' | 'saveFailed'>('loading')
  const editor = useRef<HTMLTextAreaElement>(null)
  const note = useRef<Note>(undefined)
  const sequence = useRef(0)
  const dirty = useRef(false)
  const composing = useRef(false)
  // The stored note has changes that the editor doesn't show yet.
  const behind = useRef(false)
  const refresh = useRef(() => {})
  const latest = useRef('')
  // The note was deleted elsewhere, and its text is being kept in a new one.
  const gone = useRef(false)

  useEffect(() => {
    let load = 0
    refresh.current = async () => {
      // Replacing the text now would drop an unsaved edit or break an input method.
      if (dirty.current || composing.current) {
        behind.current = true
        return
      }
      behind.current = false
      const current = ++load
      const before = sequence.current
      try {
        const result = await openNote(account, file.id)
        if (current !== load) return result.close()
        if (sequence.current !== before || composing.current) {
          result.close()
          return refresh.current()
        }
        if (editor.current) show(editor.current, result, note.current)
        note.current?.close()
        note.current = result
        setText(result.text)
        setStatus('saved')
      } catch {
        if (current === load) setStatus('loadFailed')
      }
    }
    const received = (event: Event) => {
      if ((event as CustomEvent).detail === file.id) refresh.current()
    }
    refresh.current()
    edits.addEventListener('received', received)
    return () => {
      load++
      refresh.current = () => {}
      edits.removeEventListener('received', received)
      note.current?.close()
      note.current = undefined
    }
  }, [account, file.id])

  async function save(text: string) {
    const target = note.current!
    dirty.current = true
    latest.current = text
    const edit = ++sequence.current
    setStatus('saving')
    try {
      const result = await target.save(text)
      if (result === 'deleted') {
        if (gone.current) return
        gone.current = true
        if (editor.current) editor.current.readOnly = true
        await target.saveCopy(latest.current)
        return
      }
      if (result !== 'saved') behind.current = true
      if (edit !== sequence.current) return
      if (result === 'conflict') {
        await target.saveCopy(text, t('conflictCopy'))
        if (edit !== sequence.current) return
      }
      dirty.current = false
      setStatus('saved')
      if (behind.current) refresh.current()
    } catch {
      gone.current = false
      if (edit === sequence.current) setStatus('saveFailed')
    }
  }

  useEffect(() => {
    if (status !== 'saving' && status !== 'saveFailed') return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [status])

  return <article>
    <h1>{file.name}</h1>
    {status === 'loadFailed' ? <Alert>{t(status)}</Alert> :
      status === 'saveFailed' ? <>
        <Alert>{t(status)}</Alert>
        <Button onClick={() => save(editor.current!.value)}>{t('retrySave')}</Button>
      </> : <div className="meta" role="status">{t(status)}</div>}
    {text !== undefined && <textarea className="note-body" aria-label={t('noteText')} placeholder={t('write')}
      autoComplete="off" spellCheck={false} ref={editor} defaultValue={text}
      onCompositionStart={() => { composing.current = true }}
      onCompositionEnd={() => { composing.current = false; if (behind.current) refresh.current() }}
      onChange={event => void save(event.currentTarget.value)} />}
  </article>
}
