<!-- The main screen: spaces and the file tree in the sidebar, the selected item beside it. -->
<script lang="ts">
  import { api, call, type Item, type NewItem, type Space } from './api'
  import Message from './Message.svelte'
  import Section from './Section.svelte'
  import Spaces from './Spaces.svelte'

  const LAST_SPACE = 'agrat.space'

  let { initialSpaces }: { initialSpaces: Space[] } = $props()

  // svelte-ignore state_referenced_locally
  let spaces = $state(initialSpaces)
  let spaceId = $state(lastSpaceId())
  let items = $state<Item[]>([])
  let selected = $state<Item | null>(null)
  let loadFailed = $state(false)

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

  /** Creates an item in the selected folder, or at the top of the area if no folder in it is selected. */
  async function createItem(area: NewItem['area'], kind: NewItem['kind'], name: string) {
    const parent = selected?.kind === 'folder' && selected.area === area ? selected.id : null
    await call(api.items.$post({ json: { space_id: spaceId, parent_id: parent, area, kind, name } }))
    await loadItems(spaceId)
  }
</script>

<div class="library">
  <aside>
    <Spaces {spaces} open={space} onopen={openSpace} oncreate={createSpace} />

    {#if loadFailed}
      <Message text="Can't load this space" onretry={() => loadItems(spaceId)} />
    {:else}
      <Section
        title="Inbox"
        items={items.filter((i) => i.area === 'inbox')}
        selectedId={selected?.id}
        onselect={(item) => (selected = item)}
        createLabel="New note"
        oncreate={(name) => createItem('inbox', 'note', name)}
      />
      <Section
        title="Library"
        items={items.filter((i) => i.area === 'library')}
        selectedId={selected?.id}
        onselect={(item) => (selected = item)}
        createLabel="New folder"
        oncreate={(name) => createItem('library', 'folder', name)}
      />
    {/if}
  </aside>

  <main>
    <h2>{selected?.name ?? space.name}</h2>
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
</style>
