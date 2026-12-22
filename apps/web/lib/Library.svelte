<!-- The main screen: spaces, uploads and the file tree in the sidebar, and the selected item beside it. -->
<script lang="ts">
  import FolderPlus from '@lucide/svelte/icons/folder-plus'
  import NotebookPen from '@lucide/svelte/icons/notebook-pen'
  import { api, call, type Destination, type Item, type NewItem, type Space } from './api'
  import { dropZone, ignoreDrop } from './drop'
  import FileView from './FileView.svelte'
  import { setClose, setItems } from './library'
  import Message from './Message.svelte'
  import Section from './Section.svelte'
  import Spaces from './Spaces.svelte'
  import UploadList from './UploadList.svelte'
  import { Uploads } from './uploads.svelte'

  const LAST_SPACE = 'agrat.space'

  let { initialSpaces }: { initialSpaces: Space[] } = $props()

  // svelte-ignore state_referenced_locally
  let spaces = $state(initialSpaces)
  let spaceId = $state(lastSpaceId())
  let items = $state<Item[]>([])
  let selected = $state<Item | null>(null)
  let loadFailed = $state(false)
  const uploads = new Uploads((to) => {
    if (to.space_id === spaceId) loadItems(spaceId)
  })

  setItems(() => items)
  setClose(() => (selected = null))

  const opened = $derived(selected?.kind === 'folder' ? null : selected)
  const space = $derived(spaces.find((s) => s.id === spaceId)!)

  /** The space that was open last time, or the first one. Everyone has at least one. */
  function lastSpaceId() {
    const last = localStorage.getItem(LAST_SPACE)
    return spaces.some((s) => s.id === last) ? last! : spaces[0]!.id
  }

  $effect(() => {
    loadItems(spaceId)
  })

  function openSpace(id: string) {
    if (id === spaceId) return
    localStorage.setItem(LAST_SPACE, id)
    spaceId = id
    items = []
    selected = null
  }

  async function loadItems(id: string) {
    try {
      const result = await call(api.spaces[':spaceId'].items.$get({ param: { spaceId: id } }))
      if (id !== spaceId) return // Another space was opened while this one was loading.
      items = result.items
      loadFailed = false
    } catch {
      if (id === spaceId) loadFailed = true
    }
  }

  async function createSpace(name: string) {
    const { id } = await call(api.spaces.$post({ json: { name } }))
    spaces.push({ id, name, position: spaces.length })
    openSpace(id)
  }

  /** Where something new in an area goes: into the selected folder, next to the selected item, or at the top. */
  function destination(area: NewItem['area']): Destination {
    const nearby = selected?.area === area ? selected : null
    return { space_id: spaceId, area, parent_id: nearby?.kind === 'folder' ? nearby.id : (nearby?.parent_id ?? null) }
  }

  const newNote = { kind: 'note', label: 'New note', icon: NotebookPen } as const
  const newFolder = { kind: 'folder', label: 'New folder', icon: FolderPlus } as const

  async function createItem(area: NewItem['area'], kind: NewItem['kind'], name: string) {
    const { id } = await call(api.items.$post({ json: { ...destination(area), kind, name } }))
    await loadItems(spaceId)
    if (kind === 'note') selected = items.find((item) => item.id === id) ?? null
  }

  /** Asks before leaving the page while files are still being uploaded. */
  function onbeforeunload(e: BeforeUnloadEvent) {
    if (uploads.running) e.preventDefault()
  }
</script>

<svelte:window ondragover={ignoreDrop} ondrop={ignoreDrop} {onbeforeunload} />

<div class={['library', { reading: opened }]}>
  <aside>
    <Spaces {spaces} open={space} onopen={openSpace} oncreate={createSpace} />
    <UploadList {uploads} />

    {#if loadFailed}
      <Message text="Can't load this space" onretry={() => loadItems(spaceId)} />
    {:else}
      <Section
        title="Inbox"
        items={items.filter((i) => i.area === 'inbox')}
        selectedId={selected?.id}
        onselect={(item) => (selected = item)}
        creatable={[newNote]}
        oncreate={(kind, name) => createItem('inbox', kind, name)}
        onupload={(files) => uploads.add(files, destination('inbox'))}
        ondrop={(files, parent_id) => uploads.add(files, { space_id: spaceId, area: 'inbox', parent_id })}
      />
      <Section
        title="Library"
        items={items.filter((i) => i.area === 'library')}
        selectedId={selected?.id}
        onselect={(item) => (selected = item)}
        creatable={[newNote, newFolder]}
        oncreate={(kind, name) => createItem('library', kind, name)}
        onupload={(files) => uploads.add(files, destination('library'))}
        ondrop={(files, parent_id) => uploads.add(files, { space_id: spaceId, area: 'library', parent_id })}
      />
    {/if}
  </aside>

  <main {@attach dropZone((files) => uploads.add(files, destination('library')))}>
    {#if opened}
      <FileView file={opened} />
    {:else}
      <h2>{selected?.name ?? space.name}</h2>
    {/if}
  </main>
</div>

<style>
  .library {
    display: grid;
    grid-template-columns: var(--sidebar-w) 1fr;
    height: 100%;
  }
  aside {
    display: grid;
    grid-template-columns: minmax(0, 1fr); /* Long names are cut off instead of widening the sidebar. */
    align-content: start;
    gap: var(--s-6);
    padding: var(--s-5);
    background: var(--panel);
    overflow-y: auto;
  }
  main {
    padding: var(--s-6);
    background: var(--sheet);
    overflow-y: auto;
  }
  /* Small screens show the sidebar or the open file, one at a time. */
  @media (max-width: 800px) {
    .library {
      grid-template-columns: minmax(0, 1fr);
    }
    .reading aside,
    .library:not(.reading) main {
      display: none;
    }
    .reading main {
      padding: var(--s-3);
    }
  }
</style>
