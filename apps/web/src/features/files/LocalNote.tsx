import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert } from '@/components/Alert'
import { Button } from '@/components/Button'
import { useOpenAccount } from '@/features/auth/device'
import { edits, openNote } from './storage'
import type { Entry } from './sample'

type Note = Awaited<ReturnType<typeof openNote>>

export function LocalNote({ file }: { file: Entry }) {
  const { t } = useTranslation('files')
  const account = useOpenAccount()!
  const [note, setNote] = useState<Note>()
  const [status, setStatus] = useState<'loading' | 'saved' | 'saving' | 'loadFailed' | 'saveFailed'>('loading')
  const editor = useRef<HTMLTextAreaElement>(null)
  const sequence = useRef(0)

  const dirty = useRef(false)
  useEffect(() => {
    let load = 0
    let opened: Note | undefined
    function refresh(event?: Event) {
      if (event && (event as CustomEvent).detail !== file.id) return
      if (dirty.current) return
      const current = ++load
      const before = sequence.current
      openNote(account, file.id).then(result => {
        if (current !== load || sequence.current !== before) return result.close()
        opened?.close()
        opened = result
        if (editor.current) editor.current.value = result.text
        setNote(result)
        setStatus('saved')
      }).catch(() => { if (current === load) setStatus('loadFailed') })
    }
    refresh()
    edits.addEventListener('received', refresh)
    return () => { load++; edits.removeEventListener('received', refresh); opened?.close() }
  }, [account, file.id])

  async function save(text: string) {
    dirty.current = true
    const edit = ++sequence.current
    setStatus('saving')
    try {
      await note!.save(text)
      if (edit === sequence.current) { dirty.current = false; setStatus('saved') }
    } catch {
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
    {note && <textarea className="note-body" aria-label={t('noteText')} placeholder={t('write')}
      autoComplete="off" spellCheck={false} ref={editor} defaultValue={note.text}
      onChange={event => void save(event.currentTarget.value)} />}
  </article>
}
