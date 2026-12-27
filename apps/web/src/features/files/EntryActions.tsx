import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from '@tanstack/react-router'
import { Form } from '@base-ui/react/form'
import { Input } from '@base-ui/react/input'
import { Alert } from '@/components/Alert'
import { Button } from '@/components/Button'
import { MenuItem } from '@/components/Menu'
import { Modal } from '@/components/Modal'
import { type Entry, withContents } from './entries'
import { FolderSelect } from './FolderSelect'
import { act, removeEntry, updateEntry, useEntries, useLibrary } from './library'
import './EntryActions.css'

export type Action = { name: 'rename' | 'move' | 'delete', entry: Entry }

/** For the menu of a file or folder. */
export function EntryItems({ entry }: { entry: Entry }) {
  const { t } = useTranslation('files')
  return <>
    <MenuItem icon="rename" onClick={() => act({ name: 'rename', entry })}>{t('rename')}</MenuItem>
    <MenuItem icon="move" onClick={() => act({ name: 'move', entry })}>{t('move')}</MenuItem>
    <MenuItem icon="delete" onClick={() => act({ name: 'delete', entry })}>{t('delete')}</MenuItem>
  </>
}

const close = () => useLibrary.setState({ action: undefined })

function Fields({ name, entry }: Action) {
  const { t } = useTranslation('files')
  const entries = useEntries()
  const navigate = useNavigate()
  const { id: open } = useParams({ strict: false })
  const [parent, setParent] = useState(entry.parent!)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const contents = withContents(entry.id, entries)

  async function submit(form: HTMLFormElement) {
    if (saving) return
    const typed = String(new FormData(form).get('name') ?? '').trim()
    if (name === 'rename' && !typed) return
    setSaving(true)
    try {
      if (name === 'delete') {
        const gone = await removeEntry(entry.id)
        if (open && gone.includes(open)) void navigate({ to: '/' })
      } else if (name === 'move' && parent !== entry.parent) await updateEntry(entry.id, { parent })
      else if (name === 'rename' && typed !== entry.name) await updateEntry(entry.id, { name: typed })
      close()
    } catch {
      setSaving(false)
      setFailed(true)
    }
  }

  return <Form className="entry-action" onSubmit={e => { e.preventDefault(); void submit(e.currentTarget) }}>
    {name === 'delete' ? <p>{contents.length > 1
      ? t('deleteFolder', { name: entry.name, number: contents.length - 1 })
      : t('deleteFile', { name: entry.name })}</p> :
      name === 'move' ? <FolderSelect entries={entries} without={contents} value={parent} onChange={setParent} /> :
      <Input autoFocus required maxLength={120} name="name" aria-label={t('name')} defaultValue={entry.name}
        onFocus={e => e.currentTarget.select()} />}
    {failed && <Alert>{t('changeFailed')}</Alert>}
    <div className="buttons">
      <Button onClick={close}>{t('cancel')}</Button>
      <Button main type="submit" disabled={saving}>{t(name)}</Button>
    </div>
  </Form>
}

/** Shows up when `act` was called. */
export function EntryDialog() {
  const action = useLibrary(({ action }) => action)
  const { t } = useTranslation('files')
  return <Modal open={!!action} setOpen={open => { if (!open) close() }} label={action ? t(action.name) : ''}>
    {action && <Fields {...action} />}
  </Modal>
}
