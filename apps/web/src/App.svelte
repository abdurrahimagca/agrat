<script lang="ts">
  import { api, ApiError, type Item, type Space, type User } from './lib/api'
  import Discovery from './lib/Discovery.svelte'
  import Empty from './lib/Empty.svelte'
  import { revealMatch } from './lib/match'
  import Tree from './lib/Tree.svelte'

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
    const data = await api.items(id)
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
    await api.createItem({ space_id: spaceId, parent_id: parent, area: d.area, kind: d.kind, name })
    await loadItems(spaceId)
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
      {#if spaceId}
        <Discovery {spaceId} {selected} {items} {open} refresh={()=>loadItems(spaceId!)} />
      {/if}

      {#each [{ area: 'inbox', title: 'Inbox', list: inbox, kind: 'note', action: 'New note' }, { area: 'library', title: 'Library', list: library, kind: 'folder', action: 'New folder' }] as section (section.area)}
        <section class="section">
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
          <Tree items={section.list} selectedId={selected?.id ?? null} onselect={(i) => open(i.id,spaceId!)} />
        </section>
      {/each}
    </aside>

    <main class="main">
      <h2>{selected?.name ?? space?.name ?? ''}</h2>
      {#if hit}<p data-excerpt>{hit.snippet}</p>{/if}
      {#if !items.length}<Empty label="Empty space"/>{:else if selected}<aside aria-label="Margin"><Empty label="No comments"/></aside>{/if}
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
