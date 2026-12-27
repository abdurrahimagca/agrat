import { useTranslation } from 'react-i18next'
import type { Entry } from './entries'

function path(folder: Entry, entries: Entry[]): string {
  const parent = entries.find(entry => entry.id === folder.parent)
  return parent ? `${path(parent, entries)} / ${folder.name}` : folder.name
}

type Props = {
  entries: Entry[]
  /** Folders that can't be chosen. */
  without?: string[]
  value: string
  onChange: (id: string) => void
}

export function FolderSelect({ entries, without = [], value, onChange }: Props) {
  const { t } = useTranslation('files')
  return <select className="folder-select" aria-label={t('location')} value={value} onChange={e => onChange(e.target.value)}>
    {entries.filter(entry => entry.kind === 'folder' && !without.includes(entry.id)).map(entry =>
      <option key={entry.id} value={entry.id}>{path(entry, entries)}</option>)}
  </select>
}
