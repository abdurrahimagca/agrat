import { maxSize } from './attachment'
import { useState, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from '@tanstack/react-router'
import { Form } from '@base-ui/react/form'
import { Input } from '@base-ui/react/input'
import { Button } from '@/components/Button'
import { Icon } from '@/components/Icon'
import { Modal } from '@/components/Modal'
import type { NewEntry } from './entries'
import { FolderSelect } from './FolderSelect'
import { showSidebar } from './layout'
import { addEntry, useEntries, useLibrary } from './library'
import './NewDialog.css'

const setOpen = (creating: boolean) => useLibrary.setState({ creating })

function Choices({ folder }: { folder: string }) {
  const { t } = useTranslation('files')
  const entries = useEntries()
  const navigate = useNavigate()
  const [parent, setParent] = useState(folder)
  const [kind, setKind] = useState<'note' | 'folder'>()
  const picker = useRef<HTMLInputElement>(null)
  const [tooLarge, setTooLarge] = useState(false)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)

  async function add(created: NewEntry, upload?: File) {
    setSaving(true)
    try {
      const { id, kind } = await addEntry(created, upload)
      setOpen(false)
      if (kind === 'folder') showSidebar(true)
      else void navigate({ to: '/files/$id', params: { id } })
    } catch {
      setSaving(false)
      setFailed(true)
    }
  }

  return <Form className="new" onSubmit={e => {
    e.preventDefault()
    const name = String(new FormData(e.currentTarget).get('name')).trim()
    if (!kind || !name || saving) return
    void add({ parent, kind, name })
  }}>
    <FolderSelect entries={entries} value={parent} onChange={setParent} />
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
        void add({ parent, kind: 'attachment', name: file.name }, file)
      }} />
      <Button disabled={saving} onClick={() => picker.current?.click()}><Icon name="upload" />{t(saving ? 'encrypting' : 'upload')}</Button>
    </div>}
    {tooLarge && <p role="alert">{t('tooLarge')}</p>}
    {failed && <p role="alert">{t('createFailed')}</p>}
  </Form>
}

/** Shows up when `showNew` was called. New files go into `folder` unless another one is chosen. */
export function NewDialog({ folder }: { folder: string }) {
  const { t } = useTranslation('files')
  const open = useLibrary(({ creating }) => creating)
  return <Modal open={open} setOpen={setOpen} label={t('new')}><Choices folder={folder} /></Modal>
}
