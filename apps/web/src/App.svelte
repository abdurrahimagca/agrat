<script lang="ts">
  import Readers from './lib/Readers/Readers.svelte'
  import Formats from './lib/Formats/Formats.svelte'
  import { formatOf } from './lib/Formats/documents'
  import Backlinks from './lib/Backlinks.svelte'
  import { citation, cite } from '../../citations'
  import { locate, source } from './lib/citations'
  import { tick, onDestroy } from 'svelte'
  import Note from './lib/Note.svelte'
  import Annotations from './lib/Annotations.svelte'
  import Drawing from './lib/Drawing.svelte'
  import Account from "./lib/Account.svelte"
  import Share from "./lib/Share.svelte"
  import Export from './lib/Export.svelte'
  import { api, call, ApiError, type Item, type Space, type User } from './lib/api'
  import Discovery from './lib/Discovery.svelte'
  import Empty from './lib/Empty.svelte'
  import { revealMatch } from './lib/match'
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

  let browsing = $state(true)
  let user = $state<User | null>(null)
  let spaces = $state<Space[]>([])
  let spaceId = $state<string | null>(localStorage.getItem('agrat.space'))
  let items = $state<Item[]>([])
  let selected = $state<(Item & { version?: string }) | null>(null)
  let draft = $state<Draft | null>(null)
  let draftName = $state('')
  let status = $state<'loading' | 'ready' | 'signed-out' | 'error'>('loading')

  const space = $derived(spaces.find((s) => s.id === spaceId) ?? null)
  const inbox = $derived(items.filter((i) => i.area === 'inbox'))
  const library = $derived(items.filter((i) => i.area === 'library'))

  let target = $state<ReturnType<typeof citation>>()
  let unavailable = $state(false)
  let release: (() => void) | undefined
  let generation = 0

  function clearTarget() {
    generation++
    release?.()
    target = undefined
    unavailable = false
  }

  function browse() {
    clearTarget()
    if (location.hash.startsWith('#/cite/')) history.replaceState(null, '', location.pathname)
  }

  async function follow() {
    clearTarget()
    const link = citation(location.hash)
    if (!link) return
    const request = generation
    try {
      const { item } = await source(link.id)
      if (request !== generation) return
      spaceId = item.space_id
      await tick()
      if (request !== generation) return
      selected = { ...item, version: link.version === 'current' ? undefined : link.version }
      target = link
      await tick()
      if (request === generation) release = locate(link)
    } catch {
      if (request === generation) unavailable = true
    }
  }

  function rememberSource(event: MouseEvent) {
    if (!selected || target || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    const a = event.target instanceof Element && event.target.closest('a')
    if (a && a.origin === location.origin && citation(a.hash)) {
      const fallback = cite(selected.id, null, { kind: selected.format ?? 'md' })
      history.replaceState(null, '', fallback)
    }
  }

  onDestroy(clearTarget)

  async function load() {
    try {
      const me = await call(api.me.$get())
      user = me.user
      spaces = me.spaces
      if (!spaces.some((s) => s.id === spaceId)) spaceId = spaces[0]?.id ?? null
      status = 'ready'
      void follow()
    } catch (e) {
      status = e instanceof ApiError && e.status === 401 ? 'signed-out' : 'error'
    }
  }

  type Match = {snippet:string;locator:string|null;query:string}
  let hit = $state<Match | null>(null)
  $effect(() => {
    if(hit) return revealMatch(hit.locator,hit.query)
  })
  let pending: {id:string;space:string;match?:Match} | null = null
  function open(id:string,space:string,match?:Match) {
    if(spaceId!==space) {pending={id,space,match};spaceId=space;return}
    selected=items.find(item=>item.id===id)??null
    hit=match??null
    if(match) window.dispatchEvent(new CustomEvent('agrat:match',{detail:{id,...match}}))
  }

  async function loadItems(id: string) {
    const data = await call(api.spaces[':spaceId'].items.$get({ param: { spaceId: id } }))
    if(spaceId!==id) return
    items = data.items
    selected=items.find(item=>item.id===selected?.id)??null
    hit=null
    if(pending?.space===id) {open(pending.id,id,pending.match);pending=null}
  }

  $effect(() => {
    if (!spaceId) return
    localStorage.setItem('agrat.space', spaceId)
    selected = null
    loadItems(spaceId)
  })

  function startDraft(d: Draft) {
    browse()
    draft = d
    draftName = ''
  }

  async function commitDraft() {
    const name = draftName.trim()
    const d = draft
    draft = null
    if (!name || !d) return
    if ('space' in d) {
      const { id } = await call(api.spaces.$post({ json: { name } }))
      await load()
      spaceId = id
      return
    }
    if (!spaceId) return
    const parent = selected?.kind === 'folder' && selected.area === d.area ? selected.id : null
    const created = await call(api.items.$post({ json: { space_id: spaceId, parent_id: parent, area: d.area, kind: d.kind, name } }))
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

<svelte:window onclickcapture={rememberSource} onhashchange={follow} />

{#if status === 'ready' && user}
  <div class={["app", { browse: browsing }]}>
    <aside class="side">
      <nav class="spaces" aria-label="Spaces">
        {#each spaces as s (s.id)}
          <button class="btn" aria-pressed={s.id === spaceId} onclick={() => { browse(); spaceId = s.id }}>{s.name}</button>
        {/each}
        {#if draft && 'space' in draft}
          <input class="field" aria-label="Space name" bind:value={draftName} onkeydown={draftKeys} onblur={commitDraft} {@attach focus} />
        {:else}
          <button class="btn" aria-label="New space" onclick={() => startDraft({ space: true })}>+</button>
        {/if}
      </nav>
      {#if spaceId}
        <Discovery {spaceId} {selected} {items} {open} refresh={()=>loadItems(spaceId!)} />
      {/if}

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
          {#if !section.list.length}<Empty label={section.title}/>{/if}
          <Tree items={section.list} selectedId={selected?.id ?? null} onselect={(i) => { browse(); open(i.id, spaceId!); if (i.kind !== 'folder') browsing = false }} />
        </section>
      {/each}
      <Account {user}/>
    </aside>

    <main class="main" {@attach dropzone}>
      <button class="btn back" onclick={() => (browsing = true)}>‹ {space?.name}</button>
      {#if uploadError}<p role="alert">{uploadError}</p>{/if}
      <h2>{selected?.name ?? space?.name ?? ''}</h2>
      {#if selected && selected.kind !== "folder"}{#key selected.id}<Share item={selected}/><Export item={selected} />{/key}{/if}
      {#if selected?.kind === 'file'}
        {#key selected.id}
          {#if ['html', 'docx', 'csv', 'image'].includes(formatOf(selected) ?? '')}
            <Formats item={selected} />
          {:else}
            <Readers item={selected} />
          {/if}
        {/key}
      {:else if selected?.kind === 'note'}
        {#key selected.id + target?.version}
          <Note id={selected.id} version={target?.version === 'current' ? undefined : target?.version} />
        {/key}
      {/if}
      {#if unavailable}<p role="alert">Source unavailable</p>{/if}
      {#if target && selected?.kind === 'file' && target.anchor.quote}
        <blockquote><mark>{target.anchor.quote}</mark></blockquote>
      {/if}
      {#if selected && selected.kind !== 'folder'}
        {#key selected.id}<Annotations itemId={selected.id} />{/key}
        {#key selected.id}<Drawing itemId={selected.id} />{/key}
        {#key selected.id}<Backlinks id={selected.id} />{/key}
      {/if}
      {#if hit}<p data-excerpt>{hit.snippet}</p>{/if}
      {#if !items.length}<Empty label="Empty space"/>{/if}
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
  :global(::highlight(passage)) { color: var(--ink); background: #ffe785; }
  .back { display: none; }
  @media (max-width: 640px) {
    .app { grid-template-columns: minmax(0,1fr); height: 100dvh; }
    .side, .main { padding: var(--s-4); overscroll-behavior: contain; }
    .browse .main, .app:not(.browse) .side { display: none; }
    .back { display: block; margin-bottom: var(--s-4); }
    .app { --control-h: 44px; }
    h2 { overflow-wrap: anywhere; }
  }
</style>
