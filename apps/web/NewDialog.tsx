import { useState } from 'react'
import { Form } from '@base-ui/react/form'
import { Input } from '@base-ui/react/input'
import { Button } from './components/Button'
import { Icon } from './components/icons'
import { Modal } from './components/Popups'
import type { Entry } from './library'
import { strings } from './strings'

type Kind = 'note' | 'folder'

type Props = {
  open: boolean
  setOpen: (open: boolean) => void
  entries: Entry[]
  /** The folder chosen at first. */
  folder: string
  add: (entry: { parent: string, kind: Kind, name: string }) => void
}

function path(folder: Entry, entries: Entry[]): string {
  const parent = entries.find(entry => entry.id === folder.parent)
  return parent ? `${path(parent, entries)} / ${folder.name}` : folder.name
}

function Choices({ entries, folder, add }: Pick<Props, 'entries' | 'folder' | 'add'>) {
  const [parent, setParent] = useState(folder)
  const [kind, setKind] = useState<Kind>()
  return <Form onSubmit={e => {
    e.preventDefault()
    const name = String(new FormData(e.currentTarget).get('name')).trim()
    if (kind && name) add({ parent, kind, name })
  }}>
    <select aria-label={strings.location} value={parent} onChange={e => setParent(e.target.value)}>
      {entries.filter(entry => entry.kind === 'folder').map(entry =>
        <option key={entry.id} value={entry.id}>{path(entry, entries)}</option>)}
    </select>
    {kind ? <div className="name">
      <Input autoFocus required maxLength={120} name="name" aria-label={strings.fileName}
        placeholder={kind === 'note' ? strings.note : strings.folder} />
      <Button main type="submit">{strings.create}</Button>
    </div> : <div className="choices">
      <Button onClick={() => setKind('note')}><Icon name="newNote" />{strings.note}</Button>
      <Button onClick={() => setKind('folder')}><Icon name="newFolder" />{strings.folder}</Button>
      <Button disabled><Icon name="upload" />{strings.upload}</Button>
    </div>}
  </Form>
}

export function NewDialog({ open, setOpen, ...choices }: Props) {
  return <Modal open={open} setOpen={setOpen} label={strings.new}><Choices {...choices} /></Modal>
}
