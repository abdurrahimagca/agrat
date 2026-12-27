import { useTranslation } from 'react-i18next'
import { IconButton } from '@/components/Button'
import { closeDrawer, showSidebar } from '@/features/files/layout'
import { showNew, useLibrary } from '@/features/files/library'
import { syncNow } from '@/features/files/syncing'
import { FileTree } from '@/features/files/FileTree'
import { Uploads } from '@/features/files/Uploads'
import { Home } from './Home'
import { SpaceMenu } from './SpaceMenu'
import './Sidebar.css'

export function Sidebar() {
  const { t } = useTranslation(['app', 'files'])
  const state = useLibrary(({ state }) => state)
  const status = useLibrary(({ status }) => status)
  return <aside>
    <header>
      <Home onClick={closeDrawer} />
      <IconButton icon="plus" disabled={state !== 'ready'} label={t('files:new')} onClick={showNew} />
    </header>
    <FileTree />
    <Uploads />
    <button className="sync meta" type="button" title={t('files:syncNow')} onClick={syncNow}>
      {t(`files:${status}`)}
    </button>
    <footer>
      <SpaceMenu />
      <IconButton icon="sidebar" label={t('closeSidebar')} onClick={() => showSidebar(false)} />
    </footer>
  </aside>
}
