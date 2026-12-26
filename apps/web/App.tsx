import { useEffect, useRef, useState } from 'react'
import { ChevronDown, FolderPlus, PanelLeftClose, PanelLeftOpen, Plus, SquarePen, Upload } from 'lucide-react'
import { type Entry, library } from './library'
import { FileView } from './FileView'

const compact = window.matchMedia('(max-width: 899px)')

function Home({ onClick, small = false }: { onClick: () => void, small?: boolean }) {
  return <button className="home" aria-label="agrat, home" onClick={onClick}>
    <img src="/favicon.svg" alt="" />{!small && 'agrat'}
  </button>
}

export function App() {
  const [entries, setEntries] = useState(library)
  const [file, setFile] = useState<Entry>()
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

  function open(entry?: Entry) {
    drawer.current?.close()
    setFile(entry)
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
        <button key={id} title={name} aria-current={file?.id === id ? 'page' : undefined}
          onClick={() => open(item)}><span>{name}</span></button>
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
      <Home onClick={() => open()} />
      <button aria-label="New" onClick={showNew}><Plus /></button>
    </header>
    <nav aria-label="Files">{tree()}</nav>
    <footer>
      Personal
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
          <Home small onClick={() => open()} />
          <button aria-label="Open sidebar" onClick={() => mobile ? drawer.current?.showModal() : setCollapsed(false)}>
            <PanelLeftOpen />
          </button>
        </>}
        <span title={file?.name}>{file?.name}</span>
      </header>
      {file ? <FileView key={file.id} file={file} openBook={() => open(library.find(e => e.id === 'yunus'))}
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
