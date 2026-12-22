<!-- The main screen: the files, uploads and spaces in the sidebar, and the open file beside it. -->
<script lang="ts">
  import PanelLeftClose from '@lucide/svelte/icons/panel-left-close'
  import Plus from '@lucide/svelte/icons/plus'
  import { api, call, type Destination, type Item, type NewItem, type Space } from './api'
  import { dropZone, ignoreDrop } from './drop'
  import FileView from './FileView.svelte'
  import HomeButton from './HomeButton.svelte'
  import { AREAS, foldersAround, setClose, setItems } from './library'
  import Message from './Message.svelte'
  import NewDialog from './NewDialog.svelte'
  import Section from './Section.svelte'
  import { sidebar } from './sidebar.svelte'
  import Spaces from './Spaces.svelte'
  import IconButton from './ui/IconButton.svelte'
  import UploadList from './UploadList.svelte'
  import { Uploads } from './uploads.svelte'
  import Header from './viewers/Header.svelte'

  const LAST_SPACE = 'agrat.space'

  let { initialSpaces }: { initialSpaces: Space[] } = $props()

  // svelte-ignore state_referenced_locally
  let spaces = $state(initialSpaces)
  let spaceId = $state(lastSpaceId())
  let items = $state<Item[]>([])
  let open = $state<Item | null>(null)
  let adding = $state(false)
  let loadFailed = $state(false)
  const uploads = new Uploads((to) => {
    if (to.space_id === spaceId) loadItems(spaceId)
  })

  const close = () => (open = null)
  setItems(() => items)
  setClose(close)

  const space = $derived(spaces.find((s) => s.id === spaceId)!)
  /** Where something new goes if nobody says where: next to the open file, or at the top of the library. */
  const nearby = $derived<Destination>({ space_id: spaceId, area: open?.area ?? 'library', parent_id: open?.parent_id ?? null })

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
    open = null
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

  type Place = Pick<Destination, 'area' | 'parent_id'>
  const inThisSpace = ({ area, parent_id }: Place): Destination => ({ space_id: spaceId, area, parent_id })

  async function createItem(kind: NewItem['kind'], name: string, to: Place) {
    await call(api.items.$post({ json: { ...inThisSpace(to), kind, name } }))
    reveal(to)
    await loadItems(spaceId)
  }

  function upload(files: File[], to: Place) {
    uploads.add(files, inThisSpace(to))
    reveal(to)
  }

  /** Opens the folders around a place, so what's new there can be seen. */
  function reveal({ area, parent_id }: Place) {
    for (const id of [area, ...foldersAround(items, parent_id).map((folder) => folder.id)]) sidebar.openFolder(id)
  }

  /** Asks before leaving the page while files are still being uploaded. */
  function onbeforeunload(e: BeforeUnloadEvent) {
    if (uploads.running) e.preventDefault()
  }
</script>

<svelte:window ondragover={ignoreDrop} ondrop={ignoreDrop} {onbeforeunload} />

<div class={['library', { collapsed: sidebar.collapsed, reading: open }]}>
  <aside aria-label="Library">
    <div class="top">
      <HomeButton />
      <IconButton icon={Plus} label="New" onclick={() => (adding = true)} />
    </div>
    <nav aria-label="Files">
      {#if loadFailed}
        <Message text="Can't load this space" onretry={() => loadItems(spaceId)} />
      {:else}
        {#each AREAS as { area, name } (area)}
          <Section
            {area}
            {name}
            items={items.filter((item) => item.area === area)}
            openId={open?.id}
            onopen={(item) => (open = item)}
            ondrop={(files, parent_id) => upload(files, { area, parent_id })}
          />
        {/each}
      {/if}
    </nav>
    <UploadList {uploads} />
    <div class="bottom">
      <Spaces {spaces} open={space} onopen={openSpace} oncreate={createSpace} />
      <span class="collapse"><IconButton icon={PanelLeftClose} label="Collapse sidebar" onclick={sidebar.toggle} /></span>
    </div>
  </aside>

  <main {@attach dropZone((files) => upload(files, nearby))}>
    {#if open}
      <FileView file={open} />
    {:else}
      <Header />
      <div class="home"><button class="btn main" onclick={() => (adding = true)}>New</button></div>
    {/if}
  </main>
</div>

{#if adding}
  <NewDialog {items} at={nearby} oncreate={createItem} onupload={upload} onclose={() => (adding = false)} />
{/if}

<style>
  .library {
    display: grid;
    grid-template-columns: var(--sidebar-w) minmax(0, 1fr);
    height: 100%;
  }
  aside {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    background: var(--panel);
    border-right: var(--border) solid var(--rule);
  }
  .top,
  .bottom {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: space-between;
    padding: var(--s-1) var(--s-2);
  }
  nav {
    flex: 1;
    display: grid;
    grid-template-columns: minmax(0, 1fr); /* Long names are cut off instead of widening the sidebar. */
    align-content: start;
    gap: var(--s-4);
    min-height: 0;
    padding: var(--s-2);
    overflow-y: auto;
  }
  main {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
    min-height: 0;
    background: var(--sheet);
  }
  main:has(> .home) {
    grid-template-rows: auto minmax(0, 1fr);
  }
  .home {
    display: grid;
    place-content: center;
  }
  .home button {
    min-height: var(--control-h-large);
    padding: 0 var(--s-5);
  }
  @media (min-width: 801px) {
    .collapsed {
      grid-template-columns: minmax(0, 1fr);
    }
    .collapsed aside {
      display: none;
    }
  }
  /* Small screens show the sidebar or the open file, one at a time. */
  @media (max-width: 800px) {
    .library {
      grid-template-columns: minmax(0, 1fr);
    }
    aside {
      border-right: 0;
    }
    .collapse,
    .reading aside,
    .library:not(.reading) main {
      display: none;
    }
  }
</style>
