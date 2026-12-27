import { useEffect, useRef, useState } from 'react'
import { Link, Outlet, useLocation, useNavigate, useParams } from '@tanstack/react-router'
import { useMutation } from '@tanstack/react-query'
import { ChevronDown, FolderPlus, LogOut, PanelLeftClose, PanelLeftOpen, Plus, Settings, SquarePen, Upload } from 'lucide-react'
import { type Entry, library } from './library'
import { FileView } from './FileView'
import { signOut, useSession } from './session'

const compact = window.matchMedia('(max-width: 899px)')

function Home({ onClick, small = false }: { onClick?: () => void, small?: boolean }) {
  return <Link to="/" className="home" aria-label="agrat, home" onClick={onClick}>
    <img src="/favicon.svg" alt="" />{!small && 'agrat'}
  </Link>
}

export function App() {
  const { data: session, signedOut } = useSession()
  const leaving = useMutation({ mutationFn: () => signOut().then(signedOut) })
  const settings = useLocation().pathname === '/settings'
  const navigate = useNavigate()
  const { id } = useParams({ strict: false })
  const [entries, setEntries] = useState(library)
  const file = entries.find(entry => entry.id === id && entry.kind !== 'folder')
  const [collapsed, setCollapsed] = useState(false)
  const [mobile, setMobile] = useState(compact.matches)
  const [closed, setClosed] = useState<string[]>([])
  const drawer = useRef<HTMLDialogElement>(null)
  const create = useRef<HTMLDialogElement>(null)
  const [parent, setParent] = useState('inbox')
  const [kind, setKind] = useState<'note' | 'folder'>()
  const hidden = mobile || collapsed

  useEffect(() => {
    function resize() {
      drawer.current?.close()
      setMobile(compact.matches)
    }
    compact.addEventListener('change', resize)
    return () => compact.removeEventListener('change', resize)
  }, [])

  const closeDrawer = () => drawer.current?.close()

  function open(entry?: Entry) {
    closeDrawer()
    void navigate(entry ? { to: '/files/$id', params: { id: entry.id } } : { to: '/' })
  }

  function showNew() {
    drawer.current?.close()
    setKind(undefined)
    setParent(file?.parent ?? 'inbox')
    create.current?.showModal()
  }

  function add(name: string) {
    if (!kind || !name) return
    const entry = { id: crypto.randomUUID(), parent, kind, name }
    setEntries([...entries, entry])
    setClosed([])
    create.current?.close()
    if (kind === 'note') open(entry)
    else if (mobile) drawer.current?.showModal()
    else setCollapsed(false)
  }

  function tree(folder?: string): React.ReactNode {
    return entries.filter(item => item.parent === folder).map(item => {
      const { id, name } = item
      const folded = closed.includes(id)
      if (item.kind !== 'folder') return (
        <Link key={id} to="/files/$id" params={{ id }} title={name} onClick={closeDrawer}><span>{name}</span></Link>
      )
      return <div key={id}>
        <button aria-expanded={!folded} onClick={() =>
          setClosed(folded ? closed.filter(key => key !== id) : [...closed, id])}>
          <ChevronDown size={16} /><span>{name}</span>
        </button>
        {!folded && <div className="branch">{tree(id)}</div>}
      </div>
    })
  }

  const sidebar = <aside>
    <header>
      <Home onClick={closeDrawer} />
      <button aria-label="New" onClick={showNew}><Plus /></button>
    </header>
    <nav aria-label="Files">{tree()}</nav>
    <footer>
      <button className="space" aria-label="Personal menu" popoverTarget="space">Personal<ChevronDown size={16} /></button>
      <div popover="auto" id="space">
        <output>{session?.username}</output>
        <Link to="/settings" onClick={closeDrawer}><Settings />Settings</Link>
        <button disabled={leaving.isPending} onClick={() => leaving.mutate()}><LogOut />Sign out</button>
        {leaving.isError && <p role="alert">Couldn't sign out</p>}
      </div>
      <button aria-label="Close sidebar" onClick={() => mobile ? drawer.current?.close() : setCollapsed(true)}>
        <PanelLeftClose />
      </button>
    </footer>
  </aside>

  return <>
    {!hidden && sidebar}
    <dialog className="drawer" aria-label="Sidebar" ref={drawer}
      onClick={e => { if (e.target === e.currentTarget) drawer.current?.close() }}>
      {mobile && sidebar}
    </dialog>
    <main>
      <header>
        {hidden && <>
          <Home small />
          <button aria-label="Open sidebar" onClick={() => mobile ? drawer.current?.showModal() : setCollapsed(false)}>
            <PanelLeftOpen />
          </button>
        </>}
        <span title={file?.name}>{settings ? 'Settings' : file?.name}</span>
      </header>
      {settings ? <Outlet /> : file ? <FileView key={file.id} file={file} openBook={() => open(library.find(e => e.id === 'yunus'))}
        close={() => open()} /> :
        <button className="primary" onClick={showNew}>New</button>}
    </main>
    <dialog aria-label="New" ref={create} onClick={e => { if (e.target === e.currentTarget) create.current?.close() }}>
      <form onSubmit={e => {
        e.preventDefault()
        add(String(new FormData(e.currentTarget).get('name')).trim())
      }}>
        <select aria-label="Location" value={parent} onChange={e => setParent(e.target.value)}>
          {entries.filter(e => e.kind === 'folder').map(e => {
            const path = [e.name]
            let ancestor = entries.find(a => a.id === e.parent)
            while (ancestor) {
              path.unshift(ancestor.name)
              ancestor = entries.find(a => a.id === ancestor?.parent)
            }
            return <option key={e.id} value={e.id}>{path.join(' / ')}</option>
          })}
        </select>
        {kind ? <div className="name">
          <input autoFocus required maxLength={120} name="name" aria-label="Name" placeholder={kind === 'note' ? 'Note' : 'Folder'} />
          <button className="primary">Create</button>
        </div> : <div className="choices">
          <button type="button" onClick={() => setKind('note')}><SquarePen />Note</button>
          <button type="button" onClick={() => setKind('folder')}><FolderPlus />Folder</button>
          <button type="button" disabled><Upload />Upload</button>
        </div>}
      </form>
    </dialog>
  </>
}
