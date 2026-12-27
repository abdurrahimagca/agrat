import { useTranslation } from 'react-i18next'
import { IconButton } from '@/components/Button'
import { FileTree } from '@/features/files/FileTree'
import type { Library } from '@/features/files/useLibrary'
import { Home } from './Home'
import { SpaceMenu } from './SpaceMenu'
import './Sidebar.css'

type Props = {
  library: Library
  showNew: () => void
  /** After following a link in it. */
  onLeave: () => void
  close: () => void
}

export function Sidebar({ library, showNew, onLeave, close }: Props) {
  const { t } = useTranslation(['app', 'files'])
  return <aside>
    <header>
      <Home onClick={onLeave} />
      <IconButton icon="plus" disabled={library.state !== 'ready'} label={t('files:new')} onClick={showNew} />
    </header>
    <FileTree library={library} onOpen={onLeave} />
    <button className="sync meta" type="button" title={t('files:syncNow')} onClick={library.sync.manual}>
      {t(`files:${library.sync.status}`)}
    </button>
    <footer>
      <SpaceMenu onLeave={onLeave} />
      <IconButton icon="sidebar" label={t('closeSidebar')} onClick={close} />
    </footer>
  </aside>
}
