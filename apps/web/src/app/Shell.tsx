import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet, useLocation, useNavigate, useParams } from '@tanstack/react-router'
import { Button, IconButton } from '@/components/Button'
import { SideDrawer } from '@/components/SideDrawer'
import { type Action, EntryDialog } from '@/features/files/EntryActions'
import { type Focus, FileView } from '@/features/files/FileView'
import { NewDialog } from '@/features/files/NewDialog'
import { type NewEntry, useLibrary } from '@/features/files/useLibrary'
import { Home } from './Home'
import { Sidebar } from './Sidebar'
import './Shell.css'

const compact = window.matchMedia('(max-width: 899px)')

/** The sidebar with the open file or the settings beside it. */
export function Shell() {
  const { t } = useTranslation(['app', 'files'])
  const navigate = useNavigate()
  const { id } = useParams({ strict: false })
  const settings = useLocation().pathname === '/settings'
  const library = useLibrary()
  const file = library.entries.find(entry => entry.id === id && entry.kind !== 'folder')
  const [mobile, setMobile] = useState(compact.matches)
  const [collapsed, setCollapsed] = useState(false)
  const [drawer, setDrawer] = useState(false)
  const [creating, setCreating] = useState(false)
  const [action, setAction] = useState<Action>()
  const [focus, setFocus] = useState<Focus>('off')
  const hidden = mobile || collapsed

  useEffect(() => {
    function resize() {
      setDrawer(false)
      setMobile(compact.matches)
    }
    compact.addEventListener('change', resize)
    return () => compact.removeEventListener('change', resize)
  }, [])

  useEffect(() => setFocus('off'), [id])

  const showSidebar = (shown: boolean) => mobile ? setDrawer(shown) : setCollapsed(!shown)
  const open = (id: string) => void navigate({ to: '/files/$id', params: { id } })

  function showNew() {
    setDrawer(false)
    setCreating(true)
  }

  function act(action: Action) {
    setDrawer(false)
    setAction(action)
  }

  async function add(created: NewEntry, upload?: File) {
    const { id, kind } = await library.add(created, upload)
    setCreating(false)
    if (kind !== 'folder') open(id)
    else showSidebar(true)
  }

  const sidebar = <Sidebar library={library} showNew={showNew} act={act} onLeave={() => setDrawer(false)}
    close={() => showSidebar(false)} />

  return <>
    {!hidden && focus === 'off' && sidebar}
    <SideDrawer open={drawer} setOpen={setDrawer} label={t('sidebar')}>{sidebar}</SideDrawer>
    <main data-focus={focus}>
      <header>
        {hidden && focus === 'off' && <>
          <Home small />
          <IconButton icon="sidebar" label={t('openSidebar')} onClick={() => showSidebar(true)} />
        </>}
        <span title={file?.name}>{settings ? t('settings') : file?.name}</span>
      </header>
      {library.sync.copied && <button className="sync-notice" onClick={library.sync.dismiss}>{t(library.sync.copied === 'kept' ? 'files:keptSaved' : 'files:conflictSaved')}</button>}
      {library.unreadable > 0 && <div className="sync-notice" role="alert">{t('files:unreadable', { number: library.unreadable })}</div>}
      {settings ? <Outlet /> : library.state === 'failed' ? <div className="offline" role="alert">{t('files:loadFailed')}</div>
        : library.state === 'loading' ? null : file ?
        <FileView key={file.id} file={file} act={act} focus={focus} setFocus={setFocus} rename={name => library.change(file.id, { name })} close={() => void navigate({ to: '/' })} /> :
        <Button main onClick={showNew}>{t('files:new')}</Button>}
    </main>
    <NewDialog open={creating} setOpen={setCreating} entries={library.entries} folder={file?.parent ?? 'inbox'}
      add={add} />
    <EntryDialog library={library} action={action} close={() => setAction(undefined)}
      onDeleted={ids => { if (id && ids.includes(id)) void navigate({ to: '/' }) }} />
  </>
}
