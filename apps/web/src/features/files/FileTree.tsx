import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from '@tanstack/react-router'
import { Button } from '@/components/Button'
import { Icon } from '@/components/Icon'
import type { Library } from './useLibrary'
import './FileTree.css'

export function FileTree({ library, onOpen }: { library: Library, onOpen: () => void }) {
  const { t } = useTranslation('files')

  function branch(folder?: string): ReactNode {
    return library.entries.filter(entry => entry.parent === folder).map(({ id, name, kind }) => {
      if (kind !== 'folder') return <Link key={id} className="button" to="/files/$id" params={{ id }} title={name}
        onClick={onOpen}><span>{name}</span></Link>
      const folded = library.folded.includes(id)
      return <div key={id}>
        <Button aria-expanded={!folded} onClick={() => library.toggle(id)}>
          <Icon small name="down" /><span>{name}</span>
        </Button>
        {!folded && <div className="branch">{branch(id)}</div>}
      </div>
    })
  }

  return <nav aria-label={t('files')}>{branch()}</nav>
}
