import { useState } from 'react'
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
  add: (entry: NewEntry) => void
}

function path(folder: Entry, entries: Entry[]): string {
  const parent = entries.find(entry => entry.id === folder.parent)
  return parent ? `${path(parent, entries)} / ${folder.name}` : folder.name
}

function Choices({ entries, folder, add }: ChoicesProps) {
  const { t } = useTranslation('files')
  const [parent, setParent] = useState(folder)
  const [kind, setKind] = useState<NewEntry['kind']>()
  return <Form className="new" onSubmit={e => {
    e.preventDefault()
    const name = String(new FormData(e.currentTarget).get('name')).trim()
    if (kind && name) add({ parent, kind, name })
  }}>
    <select aria-label={t('location')} value={parent} onChange={e => setParent(e.target.value)}>
      {entries.filter(entry => entry.kind === 'folder').map(entry =>
        <option key={entry.id} value={entry.id}>{path(entry, entries)}</option>)}
    </select>
    {kind ? <div className="name">
      <Input autoFocus required maxLength={120} name="name" aria-label={t('name')} placeholder={t(kind)} />
      <Button main type="submit">{t('create')}</Button>
    </div> : <div className="choices">
      <Button onClick={() => setKind('note')}><Icon name="newNote" />{t('note')}</Button>
      <Button onClick={() => setKind('folder')}><Icon name="newFolder" />{t('folder')}</Button>
      <Button disabled><Icon name="upload" />{t('upload')}</Button>
    </div>}
  </Form>
}

type Props = ChoicesProps & { open: boolean, setOpen: (open: boolean) => void }

export function NewDialog({ open, setOpen, ...choices }: Props) {
  const { t } = useTranslation('files')
  return <Modal open={open} setOpen={setOpen} label={t('new')}><Choices {...choices} /></Modal>
}
