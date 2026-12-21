<script lang="ts">
  import { onMount, tick } from 'svelte'
  import { api, call, type CollectionRow, type Item, type SearchHit } from './api'
  import Empty from './Empty.svelte'
  import { upload } from './upload'
  type Result = SearchHit
  type Row = CollectionRow
  let {
    spaceId,
    selected,
    items,
    open,
    refresh,
  }: {
    spaceId: string
    selected: Item | null
    items: Item[]
    open: (id: string, space: string, match?: Result & { query: string }) => void
    refresh: () => Promise<void>
  } = $props()

  let dialog: HTMLDialogElement
  let mode = $state<'search' | 'capture' | 'collection'>('search')
  let value = $state('')
  let editing = $state('')
  let results = $state<Result[]>([])
  let rows = $state<Row[]>([])
  let error = $state('')
  let busy = $state(false)
  let indexing = $state(false)
  const controller = new AbortController()
  let revision = $state(0)
  const shelves = $derived([...new Map(rows.map((row) => [row.id, row])).values()])
  async function load() {
    const space = spaceId
    try {
      const data = await call(api.spaces[':space'].collections.$get({ param: { space } }))
      if (space === spaceId) rows = data.results
    } catch {
      error = 'Collections unavailable'
    }
  }
  $effect(() => {
    void items
    rows = []
    void load()
  })
  $effect(() => {
    if (mode !== 'search') return
    void revision
    const q = value.trim()
    results = []
    if (!q) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const data = await call(api.search.$get({ query: { q } }, { init: { signal: controller.signal } }))
        if (!controller.signal.aborted) results = data.results
      } catch {
        if (!controller.signal.aborted) error = 'Search unavailable'
      }
    }, 130)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  })
  onMount(() => {
    const show = () => launch('capture')
    window.addEventListener('agrat:capture', show)
    return () => {
      controller.abort()
      window.removeEventListener('agrat:capture', show)
    }
  })

  async function launch(next: typeof mode, row?: Row) {
    value = row?.name ?? ''
    editing = row?.id ?? ''
    error = ''
    mode = next
    await tick()
    dialog.showModal()
    if (next === 'search' && !indexing) {
      indexing = true
      import('./extract')
        .then((m) => m.indexPending(controller.signal))
        .then(() => revision++)
        .catch(() => {
          if (!controller.signal.aborted) error = 'Index unavailable'
        })
        .finally(() => (indexing = false))
    }
    dialog.querySelector<HTMLElement>('textarea,input')?.focus()
  }
  function shortcuts(event: KeyboardEvent) {
    if (!(event.metaKey || event.ctrlKey)) return
    if (event.key.toLowerCase() === 'k') {
      event.preventDefault()
      launch('search')
    }
    if (event.shiftKey && event.code === 'Space') {
      event.preventDefault()
      launch('capture')
    }
  }

  /** Runs one change, then reloads collections, and the item list too when `items` is set. */
  async function mutate(work: () => Promise<unknown>, { items = false } = {}) {
    if (busy) return
    busy = true
    error = ''
    try {
      await work()
      if (dialog.open) dialog.close()
      value = ''
      await load()
      if (items) await refresh()
    } catch {
      error = 'Could not save'
    } finally {
      busy = false
    }
  }
  function submit() {
    if (mode === 'search') {
      if (results[0]) follow(results[0])
      return
    }
    if (!value.trim()) return
    const json = { name: value }
    const space = { space: spaceId }
    if (mode === 'collection')
      mutate(() =>
        editing
          ? call(api.collections[':id'].$patch({ param: { id: editing }, json }))
          : call(api.spaces[':space'].collections.$post({ param: space, json })),
      )
    else
      mutate(() => call(api.spaces[':space'].capture.$post({ param: space, json: { text: value } })), {
        items: true,
      })
  }
  function inbox(action: 'keep' | 'clear') {
    const id = selected?.id
    if (id) mutate(() => call(api.items[':id'].inbox.$post({ param: { id }, json: { action } })), { items: true })
  }
  function collect(id: string, item: string, add: boolean) {
    const param = { id, item }
    const route = api.collections[':id'].items[':item']
    mutate(() => (add ? call(route.$put({ param })) : call(route.$delete({ param }))))
  }
  function follow(result: Result) {
    dialog.close()
    open(result.id, result.space_id, { ...result, query: value.trim() })
  }
</script>

<svelte:window onkeydown={shortcuts} />
<div class="line">
  <button onclick={() => launch('search')}>Search <kbd>⌘K</kbd></button>
  <button onclick={() => launch('capture')}>Capture</button>
</div>
{#if selected?.area === 'inbox' && selected.kind !== 'folder'}
  <div class="line">
    <button onclick={() => inbox('keep')}>
      Keep in Library
    </button>
    <button
      onclick={() => {
        if (confirm('Clear this item?'))
          inbox('clear')
      }}
    >
      Clear
    </button>
  </div>
{/if}
<section>
  <div class="line">
    <strong>Collections</strong><button aria-label="New collection" onclick={() => launch('collection')}>
      +
    </button>
  </div>
  {#each shelves as shelf (shelf.id)}
    <details>
      <summary>{shelf.name}</summary>
      <div class="line">
        <button onclick={() => launch('collection', shelf)}>Rename</button>
        <button
          onclick={() => {
            if (confirm('Delete collection?')) mutate(() => call(api.collections[':id'].$delete({ param: { id: shelf.id } })))
          }}
        >
          Delete
        </button>
      </div>
      {#if selected && !rows.some((row) => row.id === shelf.id && row.item_id === selected?.id)}
        <button onclick={() => collect(shelf.id, selected.id, true)}>
          + {selected.name}
        </button>
      {/if}
      {#each rows.filter((row) => row.id === shelf.id && row.item_id) as row}
        <div class="line">
          <button onclick={() => open(row.item_id!, row.space_id!)}>{row.item_name}</button>
          <button
            aria-label={'Remove ' + row.item_name}
            onclick={() => collect(shelf.id, row.item_id!, false)}
          >
            ×
          </button>
        </div>
      {/each}
    </details>
  {/each}
</section>
{#if error}<span role="alert">{error}</span>{/if}
<dialog bind:this={dialog} aria-label={mode} onclose={() => (value = '')}>
  <form
    onsubmit={(e) => {
      e.preventDefault()
      submit()
    }}
  >
    <button type="button" aria-label="Close" onclick={() => dialog.close()}>×</button>
    {#if mode === 'capture'}
      <textarea maxlength="200" aria-label="Quick note" bind:value></textarea>
      <div class="line">
        <label>
          File<input
            type="file"
            onchange={(e) => {
              const f = e.currentTarget.files?.[0]
              if (f) mutate(() => upload(f, spaceId, 'inbox'), { items: true })
              e.currentTarget.value = ''
            }}
          />
        </label>
        <button disabled={busy}>Capture</button>
      </div>
    {:else}
      <input type="text" aria-label={mode} bind:value maxlength="200" />
      {#if mode === 'search'}
        {#if indexing}<progress aria-label="Indexing"></progress>{/if}
        {#each results as result}
          <button type="button" onclick={() => follow(result)}>
            {result.name}<small>{result.snippet}</small>
          </button>
        {:else}
          <Empty label="No results" />
        {/each}
      {:else}
        <button disabled={busy}>Save</button>
      {/if}
    {/if}
    {#if error}<span role="alert">{error}</span>{/if}
  </form>
</dialog>

<style>
  dialog {
    margin: 12dvh auto auto;
    width: min(32rem, 94vw);
    max-height: 76dvh;
    padding: var(--s-5);
    color: var(--ink);
    background: var(--sheet);
    border: 1px solid var(--rule);
    border-radius: var(--radius);
  }
  dialog::backdrop {
    background: rgb(0 0 0 / 0.18);
  }
  form {
    display: grid;
    gap: var(--s-3);
    grid-template-columns: minmax(0, 1fr);
  }
  input,
  textarea {
    font: inherit;
    background: var(--paper);
    color: inherit;
    padding: var(--s-3);
    width: 100%;
    border: 0;
    border-radius: var(--radius);
  }
  textarea {
    min-height: 8rem;
  }
  button,
  summary {
    cursor: pointer;
    background: none;
    border: none;
    text-align: left;
    overflow-wrap: anywhere;
    min-height: var(--control-h);
    padding: var(--s-1);
  }
  button:hover,
  summary:hover {
    background: var(--paper);
  }
  .line {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: var(--s-2);
    min-width: 0;
  }
  label {
    min-width: 0;
  }
  small {
    display: block;
    opacity: 0.7;
  }
  @media (max-width: 640px) {
    button,
    summary {
      min-height: 44px;
    }
  }
</style>
