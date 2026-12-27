import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from '@tanstack/react-router'
import { Button, IconButton } from '@/components/Button'
import { Icon } from '@/components/Icon'
import { Menu } from '@/components/Menu'
import { type Entry, isRoot } from './entries'
import { type Act, EntryItems } from './EntryActions'
import type { Library } from './useLibrary'
import './FileTree.css'

type Props = { library: Library, onOpen: () => void, act: Act }

export function FileTree({ library, onOpen, act }: Props) {
  const { t } = useTranslation('files')

  const row = (entry: Entry, open: ReactNode) => <div className="row">
    {open}
    {!isRoot(entry.id) && <Menu trigger={<IconButton icon="more" label={t('actions', { name: entry.name })} />}>
      <EntryItems entry={entry} act={act} />
    </Menu>}
  </div>

  function branch(folder?: string): ReactNode {
    return library.entries.filter(entry => entry.parent === folder).map(entry => {
      const { id, name, kind } = entry
      if (kind !== 'folder') return <div key={id}>
        {row(entry, <Link className="button" to="/files/$id" params={{ id }} title={name} onClick={onOpen}><span>{name}</span></Link>)}
      </div>
      const folded = library.folded.includes(id)
      return <div key={id}>
        {row(entry, <Button aria-expanded={!folded} title={name} onClick={() => library.toggle(id)}>
          <Icon small name="down" /><span>{name}</span>
        </Button>)}
        {!folded && <div className="branch">{branch(id)}</div>}
      </div>
    })
  }

  return <nav aria-label={t('files')}>{branch()}</nav>
}
