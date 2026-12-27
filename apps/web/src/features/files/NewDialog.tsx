import { maxSize } from './attachment'
import { useState, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Form } from '@base-ui/react/form'
import { Input } from '@base-ui/react/input'
import { Button } from '@/components/Button'
import { Icon } from '@/components/Icon'
import { Modal } from '@/components/Modal'
import type { Entry } from './sample'
import type { NewEntry } from './useLibrary'
import './NewDialog.css'

type ChoicesProps = {
  entries: Entry[]
  /** The folder chosen at first. */
  folder: string
  add: (entry: NewEntry, upload?: File) => Promise<void>
}

function path(folder: Entry, entries: Entry[]): string {
  const parent = entries.find(entry => entry.id === folder.parent)
  return parent ? `${path(parent, entries)} / ${folder.name}` : folder.name
}

function Choices({ entries, folder, add }: ChoicesProps) {
  const { t } = useTranslation('files')
  const [parent, setParent] = useState(folder)
  const [kind, setKind] = useState<'note' | 'folder'>()
  const picker = useRef<HTMLInputElement>(null)
  const [tooLarge, setTooLarge] = useState(false)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  return <Form className="new" onSubmit={e => {
    e.preventDefault()
    const name = String(new FormData(e.currentTarget).get('name')).trim()
    if (!kind || !name || saving) return
    setSaving(true)
    add({ parent, kind, name }).catch(() => { setSaving(false); setFailed(true) })
  }}>
    <select aria-label={t('location')} value={parent} onChange={e => setParent(e.target.value)}>
      {entries.filter(entry => entry.kind === 'folder').map(entry =>
        <option key={entry.id} value={entry.id}>{path(entry, entries)}</option>)}
    </select>
    {kind ? <div className="name">
      <Input autoFocus required maxLength={120} name="name" aria-label={t('name')} placeholder={t(kind)} />
      <Button main type="submit" disabled={saving}>{t('create')}</Button>
    </div> : <div className="choices">
      <Button onClick={() => setKind('note')}><Icon name="newNote" />{t('note')}</Button>
      <Button onClick={() => setKind('folder')}><Icon name="newFolder" />{t('folder')}</Button>
      <input ref={picker} hidden type="file" onChange={event => {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (!file || saving) return
        setTooLarge(file.size > maxSize)
        if (file.size > maxSize) return
        setSaving(true)
        add({ parent, kind: 'attachment', name: file.name }, file)
          .catch(() => { setSaving(false); setFailed(true) })
      }} />
      <Button disabled={saving} onClick={() => picker.current?.click()}><Icon name="upload" />{t(saving ? 'encrypting' : 'upload')}</Button>
    </div>}
    {tooLarge && <p role="alert">{t('tooLarge')}</p>}
    {failed && <p role="alert">{t('createFailed')}</p>}
  </Form>
}

type Props = ChoicesProps & { open: boolean, setOpen: (open: boolean) => void }

export function NewDialog({ open, setOpen, ...choices }: Props) {
  const { t } = useTranslation('files')
  return <Modal open={open} setOpen={setOpen} label={t('new')}><Choices {...choices} /></Modal>
}
