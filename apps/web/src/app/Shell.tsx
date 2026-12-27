import { useEffect, useEffectEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet, useLocation, useParams } from '@tanstack/react-router'
import { Button, IconButton } from '@/components/Button'
import { SideDrawer } from '@/components/SideDrawer'
import { useOpenAccount } from '@/features/auth/device'
import { useSession } from '@/features/auth/session'
import { EntryDialog } from '@/features/files/EntryActions'
import { FileView } from '@/features/files/FileView'
import { showSidebar, useFocus, useLayout } from '@/features/files/layout'
import { openLibrary, showNew, useLibrary } from '@/features/files/library'
import { NewDialog } from '@/features/files/NewDialog'
import { Home } from './Home'
import { Sidebar } from './Sidebar'
import './Shell.css'

const setDrawer = (drawer: boolean) => useLayout.setState({ drawer })

/** The sidebar with the open file or the settings beside it. */
export function Shell() {
  const { t } = useTranslation(['app', 'files'])
  const account = useOpenAccount()!
  const { refetch } = useSession()
  const { id } = useParams({ strict: false })
  const settings = useLocation().pathname === '/settings'
  const { files, state, unreadable, copied } = useLibrary()
  const file = files.find(entry => entry.id === id && entry.kind !== 'folder')
  const focus = useFocus(file?.id)
  const { mobile, collapsed, drawer } = useLayout()
  const hidden = mobile || collapsed

  const expired = useEffectEvent(() => void refetch())
  useEffect(() => openLibrary(account, () => expired()), [account])

  return <>
    {!hidden && focus === 'off' && <Sidebar />}
    <SideDrawer open={drawer} setOpen={setDrawer} label={t('sidebar')}><Sidebar /></SideDrawer>
    <main data-focus={focus}>
      <header>
        {hidden && focus === 'off' && <>
          <Home small />
          <IconButton icon="sidebar" label={t('openSidebar')} onClick={() => showSidebar(true)} />
        </>}
        <span title={file?.name}>{settings ? t('settings') : file?.name}</span>
      </header>
      {copied && <button className="sync-notice" onClick={() => useLibrary.setState({ copied: undefined })}>{t(copied === 'kept' ? 'files:keptSaved' : 'files:conflictSaved')}</button>}
      {unreadable > 0 && <div className="sync-notice" role="alert">{t('files:unreadable', { number: unreadable })}</div>}
      {settings ? <Outlet /> : state === 'failed' ? <div className="offline" role="alert">{t('files:loadFailed')}</div>
        : state === 'loading' ? null : file ? <FileView key={file.id} file={file} />
        : <Button main onClick={showNew}>{t('files:new')}</Button>}
    </main>
    <NewDialog folder={file?.parent ?? 'inbox'} />
    <EntryDialog />
  </>
}
