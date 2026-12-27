import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from '@tanstack/react-router'
import { Button, IconButton } from '@/components/Button'
import { Icon } from '@/components/Icon'
import { Menu } from '@/components/Menu'
import { type Entry, isRoot } from './entries'
import { EntryItems } from './EntryActions'
import { closeDrawer } from './layout'
import { toggleFolder, useEntries, useLibrary } from './library'
import './FileTree.css'

export function FileTree() {
  const { t } = useTranslation('files')
  const entries = useEntries()
  const allFolded = useLibrary(({ folded }) => folded)

  const row = (entry: Entry, open: ReactNode) => <div className="row">
    {open}
    {!isRoot(entry.id) && <Menu trigger={<IconButton icon="more" label={t('actions', { name: entry.name })} />}>
      <EntryItems entry={entry} />
    </Menu>}
  </div>

  function branch(folder?: string): ReactNode {
    return entries.filter(entry => entry.parent === folder).map(entry => {
      const { id, name, kind } = entry
      if (kind !== 'folder') return <div key={id}>
        {row(entry, <Link className="button" to="/files/$id" params={{ id }} title={name} onClick={closeDrawer}><span>{name}</span></Link>)}
      </div>
      const folded = allFolded.includes(id)
      return <div key={id}>
        {row(entry, <Button aria-expanded={!folded} title={name} onClick={() => toggleFolder(id)}>
          <Icon small name="down" /><span>{name}</span>
        </Button>)}
        {!folded && <div className="branch">{branch(id)}</div>}
      </div>
    })
  }

  return <nav aria-label={t('files')}>{branch()}</nav>
}
