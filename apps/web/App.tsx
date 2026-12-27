import { useEffect, useState } from 'react'
import { Link, Outlet, useLocation, useNavigate, useParams } from '@tanstack/react-router'
import { Button, IconButton } from './components/Button'
import { Alert } from './components/FormScreen'
import { Icon } from './components/icons'
import { Menu, MenuItem, MenuLink, SideDrawer } from './components/Popups'
import { FileView } from './FileView'
import { type Entry, library } from './library'
import { NewDialog } from './NewDialog'
import { useSession, useSignOut } from './session'
import { strings } from './strings'

const compact = window.matchMedia('(max-width: 899px)')

function Home({ onClick, small = false }: { onClick?: () => void, small?: boolean }) {
  return <Link to="/" className="home" aria-label={strings.home} onClick={onClick}>
    <img src="/favicon.svg" alt="" />{!small && strings.name}
  </Link>
}

function SpaceMenu({ onLeave }: { onLeave: () => void }) {
  const { data: session } = useSession()
  const signOut = useSignOut()
  return <Menu title={session?.username}
    trigger={<Button className="space" aria-label={strings.spaceMenu}>{strings.space}<Icon small name="down" /></Button>}>
    <MenuLink icon="settings" link={<Link to="/settings" />} onClick={onLeave}>{strings.settings}</MenuLink>
    <MenuItem icon="signOut" keepOpen disabled={signOut.isPending} onClick={() => signOut.mutate()}>
      {strings.signOut}
    </MenuItem>
    {signOut.isError && <Alert>{strings.errors.signOut}</Alert>}
  </Menu>
}

export function App() {
  const navigate = useNavigate()
  const { id } = useParams({ strict: false })
  const settings = useLocation().pathname === '/settings'
  const [entries, setEntries] = useState(library)
  const file = entries.find(entry => entry.id === id && entry.kind !== 'folder')
  const [mobile, setMobile] = useState(compact.matches)
  const [collapsed, setCollapsed] = useState(false)
  const [drawer, setDrawer] = useState(false)
  const [creating, setCreating] = useState(false)
  const [closed, setClosed] = useState<string[]>([])
  const hidden = mobile || collapsed
  const closeDrawer = () => setDrawer(false)

  useEffect(() => {
    function resize() {
      setDrawer(false)
      setMobile(compact.matches)
    }
    compact.addEventListener('change', resize)
    return () => compact.removeEventListener('change', resize)
  }, [])

  const showSidebar = (shown: boolean) => mobile ? setDrawer(shown) : setCollapsed(!shown)

  const open = (entry?: Entry) =>
    void navigate(entry ? { to: '/files/$id', params: { id: entry.id } } : { to: '/' })

  function showNew() {
    closeDrawer()
    setCreating(true)
  }

  function add(created: Omit<Entry, 'id'>) {
    const entry = { ...created, id: crypto.randomUUID() }
    setEntries([...entries, entry])
    setClosed([])
    setCreating(false)
    if (entry.kind === 'note') open(entry)
    else showSidebar(true)
  }

  function tree(folder?: string): React.ReactNode {
    return entries.filter(item => item.parent === folder).map(({ id, name, kind }) => {
      const folded = closed.includes(id)
      if (kind !== 'folder') return (
        <Link key={id} to="/files/$id" params={{ id }} title={name} onClick={closeDrawer}><span>{name}</span></Link>
      )
      return <div key={id}>
        <Button aria-expanded={!folded} onClick={() =>
          setClosed(folded ? closed.filter(key => key !== id) : [...closed, id])}>
          <Icon small name="down" /><span>{name}</span>
        </Button>
        {!folded && <div className="branch">{tree(id)}</div>}
      </div>
    })
  }

  const sidebar = <aside>
    <header>
      <Home onClick={closeDrawer} />
      <IconButton icon="plus" label={strings.new} onClick={showNew} />
    </header>
    <nav aria-label={strings.files}>{tree()}</nav>
    <footer>
      <SpaceMenu onLeave={closeDrawer} />
      <IconButton icon="sidebar" label={strings.closeSidebar} onClick={() => showSidebar(false)} />
    </footer>
  </aside>

  return <>
    {!hidden && sidebar}
    <SideDrawer open={drawer} setOpen={setDrawer} label={strings.sidebar}>{sidebar}</SideDrawer>
    <main>
      <header>
        {hidden && <>
          <Home small />
          <IconButton icon="sidebar" label={strings.openSidebar} onClick={() => showSidebar(true)} />
        </>}
        <span title={file?.name}>{settings ? strings.settings : file?.name}</span>
      </header>
      {settings ? <Outlet /> : file ?
        <FileView key={file.id} file={file} close={() => open()}
          openBook={() => open(library.find(entry => entry.id === 'yunus'))} /> :
        <Button main onClick={showNew}>{strings.new}</Button>}
    </main>
    <NewDialog open={creating} setOpen={setCreating} entries={entries} folder={file?.parent ?? 'inbox'} add={add} />
  </>
}
