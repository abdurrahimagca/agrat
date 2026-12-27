export type Entry = {
  id: string
  parent?: string
  name: string
  kind: 'folder' | 'book' | 'note' | 'attachment'
}

// Preview data from the web prototype, until spaces and sync are available.
export const sample: Entry[] = [
  { id: 'inbox', kind: 'folder', name: 'Inbox' },
  { id: 'demo', parent: 'inbox', kind: 'note', name: 'demo' },
  { id: 'new2', parent: 'inbox', kind: 'note', name: 'new2' },
  { id: 'library', kind: 'folder', name: 'Library' },
  { id: 'poetry', parent: 'library', kind: 'folder', name: 'Şiir' },
  { id: 'century', parent: 'poetry', kind: 'folder', name: '20. yüzyıl' },
  { id: 'ali', parent: 'century', kind: 'note', name: 'Ali Yüce Boyundan Utan ...' },
  { id: 'thesis', parent: 'poetry', kind: 'note', name: 'Tez notları' },
  { id: 'yunus', parent: 'poetry', kind: 'book', name: 'Yunus Emre Divanı Seçme Şiirler' },
  { id: 'empty', parent: 'library', kind: 'folder', name: 'xxxx' },
]
