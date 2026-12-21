<script lang="ts">
  import Readers from './lib/Readers/Readers.svelte'
  import Formats from './lib/Formats/Formats.svelte'
  import { formatOf } from './lib/Formats/documents'
  import Note from './lib/Note.svelte'
  import { api, ApiError, type Item, type Space, type User } from './lib/api'
  import Tree from './lib/Tree.svelte'

  import { upload } from './lib/upload'

  let uploadError = $state('')
  function dropzone(node: HTMLElement, area?: Item['area']) {
    function over(e: DragEvent) {
      if (e.dataTransfer?.types.includes('Files')) e.preventDefault()
    }
    async function drop(e: DragEvent) {
      if (!e.dataTransfer?.files.length) return
      e.preventDefault()
      const id = spaceId
      if (!id) return
      const folderId = (e.target as Element).closest<HTMLElement>('[data-folder]')?.dataset.folder
      const folder = area ? items.find(i => i.id === folderId) : selected
      const destination = area ?? folder?.area ?? 'inbox'
      const parent = folder?.kind === 'folder' ? folder.id : folder?.parent_id
      uploadError = ''
      for (const file of Array.from(e.dataTransfer.files)) {
        try {
          const created = await upload(file, id, destination, parent ?? undefined)
          if (spaceId === id) {
            await loadItems(id)
            if (spaceId === id) selected = items.find(i => i.id === created.id) ?? null
          }
        } catch {
          uploadError = 'Upload failed — ' + file.name
        }
      }
    }
    node.addEventListener('dragover', over)
    node.addEventListener('drop', drop)
    return () => {
      node.removeEventListener('dragover', over)
      node.removeEventListener('drop', drop)
    }
  }

  type Draft = { area: Item['area']; kind: 'folder' | 'note' } | { space: true }

  let user = $state<User | null>(null)
  let spaces = $state<Space[]>([])
  let spaceId = $state<string | null>(localStorage.getItem('agrat.space'))
  let items = $state<Item[]>([])
  let selected = $state<Item | null>(null)
  let draft = $state<Draft | null>(null)
  let draftName = $state('')
  let status = $state<'loading' | 'ready' | 'signed-out' | 'error'>('loading')

  const space = $derived(spaces.find((s) => s.id === spaceId) ?? null)
  const inbox = $derived(items.filter((i) => i.area === 'inbox'))
  const library = $derived(items.filter((i) => i.area === 'library'))

  async function load() {
    try {
      const me = await api.me()
      user = me.user
      spaces = me.spaces
      if (!spaces.some((s) => s.id === spaceId)) spaceId = spaces[0]?.id ?? null
      status = 'ready'
    } catch (e) {
      status = e instanceof ApiError && e.status === 401 ? 'signed-out' : 'error'
    }
  }

  async function loadItems(id: string) {
    items = (await api.items(id)).items
  }

  $effect(() => {
    if (!spaceId) return
    localStorage.setItem('agrat.space', spaceId)
    selected = null
    loadItems(spaceId)
  })

  function startDraft(d: Draft) {
    draft = d
    draftName = ''
  }

  async function commitDraft() {
    const name = draftName.trim()
    const d = draft
    draft = null
    if (!name || !d) return
    if ('space' in d) {
      const { id } = await api.createSpace(name)
      await load()
      spaceId = id
      return
    }
    if (!spaceId) return
    const parent = selected?.kind === 'folder' && selected.area === d.area ? selected.id : null
    const created = await api.createItem({ space_id: spaceId, parent_id: parent, area: d.area, kind: d.kind, name })
    await loadItems(spaceId)
    if (d.kind === "note") selected = items.find(i => i.id === created.id) ?? null
  }

  function draftKeys(e: KeyboardEvent) {
    if (e.key === 'Enter') commitDraft()
    if (e.key === 'Escape') draft = null
  }

  function focus(node: HTMLInputElement) {
    node.focus()
  }

  load()
</script>

{#if status === 'ready' && user}
  <div class="app">
    <aside class="side">
      <nav class="spaces" aria-label="Spaces">
        {#each spaces as s (s.id)}
          <button class="btn" aria-pressed={s.id === spaceId} onclick={() => (spaceId = s.id)}>{s.name}</button>
        {/each}
        {#if draft && 'space' in draft}
          <input class="field" aria-label="Space name" bind:value={draftName} onkeydown={draftKeys} onblur={commitDraft} {@attach focus} />
        {:else}
          <button class="btn" aria-label="New space" onclick={() => startDraft({ space: true })}>+</button>
        {/if}
      </nav>

      {#each [{ area: 'inbox', title: 'Inbox', list: inbox, kind: 'note', action: 'New note' }, { area: 'library', title: 'Library', list: library, kind: 'folder', action: 'New folder' }] as section (section.area)}
        <section class="section" {@attach (node) => dropzone(node, section.area as Item['area'])}>
          <div class="section-head">
            <h3>{section.title}</h3>
            <button class="btn" onclick={() => startDraft({ area: section.area as Item['area'], kind: section.kind as 'folder' | 'note' })}>
              {section.action}
            </button>
          </div>
          {#if draft && 'area' in draft && draft.area === section.area}
            <input class="field" aria-label="Name" bind:value={draftName} onkeydown={draftKeys} onblur={commitDraft} {@attach focus} />
          {/if}
          <Tree items={section.list} selectedId={selected?.id ?? null} onselect={(i) => (selected = i)} />
        </section>
      {/each}
    </aside>

    <main class="main" {@attach dropzone}>
      {#if uploadError}<p role="alert">{uploadError}</p>{/if}
      <h2>{selected?.name ?? space?.name ?? ''}</h2>
      {#if selected?.kind === 'file'}
        {#key selected.id}
          {#if ['html', 'docx', 'csv', 'image'].includes(formatOf(selected) ?? '')}
            <Formats item={selected} />
          {:else}
            <Readers item={selected} />
          {/if}
        {/key}
      {:else if selected?.kind === 'note'}
        {#key selected.id}<Note id={selected.id} />{/key}
      {/if}
    </main>
  </div>
{:else if status === 'signed-out'}
  <main class="center"><h2>Signed out</h2></main>
{:else if status === 'error'}
  <main class="center">
    <h2>Can't reach the server</h2>
    <button class="btn outline" onclick={load}>Retry</button>
  </main>
{/if}

<style>
  .app {
    display: grid;
    grid-template-columns: var(--sidebar-w) 1fr;
    height: 100%;
  }
  .side {
    background: var(--panel);
    padding: var(--s-5);
    overflow-y: auto;
    display: grid;
    align-content: start;
    gap: var(--s-6);
  }
  .spaces {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-1);
  }
  .section {
    display: grid;
    gap: var(--s-2);
  }
  .section-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: var(--s-2);
  }
  h3 {
    font: var(--weight-semibold) var(--text-lead) / var(--leading-snug) var(--font);
  }
  .main {
    display: flex;
    flex-direction: column;
    gap: var(--s-4);
    min-width: 0;
    padding: var(--s-6);
    background: var(--sheet);
    overflow-y: auto;
  }
  h2 {
    font: var(--weight-medium) var(--text-h2) / var(--leading-tight) var(--font);
    letter-spacing: var(--tracking-display);
  }
  .center {
    height: 100%;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: var(--s-5);
  }
  .btn {
    min-height: var(--control-h);
    padding: 0 var(--s-4);
    border: 0;
    border-radius: var(--radius);
    background: none;
    cursor: pointer;
    line-height: var(--leading-tight);
  }
  .btn:hover {
    background: var(--paper);
  }
  .btn[aria-pressed='true'] {
    background: var(--ink);
    color: var(--on-ink);
  }
  .btn.outline {
    box-shadow: inset 0 0 0 var(--border) var(--rule);
  }
  .field {
    min-height: var(--control-h);
    padding: 0 var(--s-3);
    border: var(--border) solid var(--rule);
    border-radius: var(--radius);
    background: var(--sheet);
    min-width: 0;
  }
</style>
