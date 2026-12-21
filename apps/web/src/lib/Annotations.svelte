<script lang="ts">
  import { onMount, untrack, type Snippet } from 'svelte'
  import { capture, resolve, type Anchor, type SelectionInfo } from './anchors'

  type Annotation = {
    id: string; kind: 'highlight' | 'comment'; anchor: Anchor; body: string | null
    guest_name: string | null; orphaned_at: number | null
  }
  type Layout = { row: Annotation; rects: DOMRect[]; top: number; x: number; y: number }
  let { itemId, children }: { itemId: string; children?: Snippet } = $props()
  const id = untrack(() => itemId)
  const endpoint = '/api/items/' + encodeURIComponent(id) + '/annotations'
  let content: HTMLDivElement
  let shell: HTMLDivElement
  let offset = $state({ left: 0, top: 0 })
  let toolbar = $state<HTMLDivElement>()
  let selection = $state<SelectionInfo | null>(null)
  let selectedTop = $state(0)
  let rows = $state<Annotation[]>([])
  let layout = $state<Layout[]>([])
  let hovered = $state('')
  let editing = $state('')
  let draft = $state('')
  let pending = $state<SelectionInfo | null>(null)
  let version: string | null = null
  let error = $state(false)
  let busy = $state(false)
  let frame = 0
  let timer: ReturnType<typeof setTimeout>
  let disposed = false
  const heights = new Map<string, number>()
  const dirty = new Map<string, boolean>()

  async function load() {
    try {
      const res = await fetch(endpoint)
      if (!res.ok) throw new Error()
      const data = await res.json()
      version = data.version_id
      rows = data.annotations.filter((a: Annotation) => a.kind === 'highlight' || a.kind === 'comment')
      error = false
      schedule()
    } catch { error = true }
  }

  async function write(method: string, suffix: string, data?: object) {
    const res = await fetch(endpoint + suffix, {
      method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(data),
    })
    if (!res.ok) throw new Error()
  }

  async function save(method: string, suffix: string, data?: object) {
    if (busy) return
    busy = true
    try {
      await write(method, suffix, data)
      editing = ''
      pending = selection = null
      draft = ''
      document.getSelection()?.removeAllRanges()
      await load()
    } catch { error = true }
    finally { busy = false }
  }

  function measure() {
    frame = 0
    const origin = shell.getBoundingClientRect()
    offset = { left: origin.left, top: origin.top }
    const edge = content.getBoundingClientRect().right
    const cards: Layout[] = []
    for (const row of rows) {
      const rects = resolve(content, row.anchor)
      if (rects !== undefined && !row.guest_name) {
        const missing = !rects.length
        if (missing !== !!row.orphaned_at) dirty.set(row.id, missing)
        else dirty.delete(row.id)
      }
      if (!rects && !row.orphaned_at && row.anchor.kind !== 'document') continue
      const first = rects?.[0]
      cards.push({ row, rects: rects ?? [], top: 0,
        x: (first?.right ?? edge) - origin.left,
        y: (first?.top ?? origin.top) - origin.top })
    }
    let bottom = 0
    for (const card of cards.sort((a, b) => a.y - b.y)) {
      if (card.row.kind !== 'comment') continue
      card.top = Math.max(bottom, card.y)
      bottom = card.top + (heights.get(card.row.id) ?? 0)
    }
    layout = cards
    clearTimeout(timer)
    if (dirty.size) timer = setTimeout(syncOrphans, 800)
  }

  async function syncOrphans() {
    for (const [key, orphaned] of [...dirty]) {
      if (disposed || dirty.get(key) !== orphaned) continue
      dirty.delete(key)
      try {
        await write('PATCH', '/' + key, { orphaned })
        const row = rows.find(r => r.id === key)
        if (row) row.orphaned_at = orphaned ? Date.now() : null
      } catch { error = true }
    }
  }

  function schedule() {
    if (!disposed) frame ||= requestAnimationFrame(measure)
  }

  function size(node: HTMLElement, key: string) {
    const observer = new ResizeObserver(() => {
      heights.set(key, node.offsetHeight)
      schedule()
    })
    observer.observe(node)
    return () => observer.disconnect()
  }

  function setSelection(info: SelectionInfo | null) {
    selection = info
    if (info) selectedTop = Math.max(0, info.rect.top - shell.getBoundingClientRect().top)
  }

  function choose() {
    if (toolbar?.contains(document.activeElement) || pending) return
    setSelection(capture(content))
  }

  function epub(event: Event) {
    const { cfi, quote, rect } = (event as CustomEvent).detail
    setSelection(quote && cfi ? { anchor: { kind:'epub', quote, cfi }, rect } : null)
  }

  function epubKey(event: Event) {
    shortcut(new KeyboardEvent('keydown', (event as CustomEvent).detail))
  }

  function scroll() {
    setSelection(null)
    schedule()
  }

  onMount(() => {
    load()
    const resize = new ResizeObserver(schedule)
    resize.observe(content)
    const mutation = new MutationObserver(schedule)
    mutation.observe(content, { subtree:true, childList:true, characterData:true, attributes:true })
    window.addEventListener('scroll', schedule, true)
    content.addEventListener('scroll', scroll, true)
    content.addEventListener('agrat:epub-selection', epub)
    content.addEventListener('agrat:epub-key', epubKey)
    return () => {
      disposed = true
      clearTimeout(timer)
      cancelAnimationFrame(frame)
      resize.disconnect()
      mutation.disconnect()
      window.removeEventListener('scroll', schedule, true)
      content.removeEventListener('scroll', scroll, true)
      content.removeEventListener('agrat:epub-selection', epub)
      content.removeEventListener('agrat:epub-key', epubKey)
    }
  })

  function highlight() {
    if (selection) save('POST', '', { kind:'highlight', anchor:selection.anchor })
  }

  function comment() {
    if (!selection) return
    pending = selection
    draft = editing = ''
    selection = null
  }

  async function copy() {
    if (!selection) return
    const v = content.querySelector<HTMLElement>('[data-version]')?.dataset.version || version || 'current'
    try {
      await navigator.clipboard.writeText(location.origin + '/#/cite/' + id + '/' + v + '/'
        + encodeURIComponent(JSON.stringify(selection.anchor)))
      selection = null
    } catch { error = true }
  }

  function shortcut(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      selection = pending = null
      editing = ''
      return
    }
    if (!selection || !e.altKey || e.repeat) return
    const action = { KeyH: highlight, KeyC: comment, KeyL: copy }[e.code]
    if (action) {
      e.preventDefault()
      action()
    }
  }

  function hover(e: PointerEvent) {
    hovered = layout.find(card => card.rects.some(rect =>
      e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom
    ))?.row.id ?? ''
  }
</script>

<svelte:document onselectionchange={choose} onkeydown={shortcut} />

{#snippet form()}
  <form onsubmit={e => {
    e.preventDefault()
    if (!draft.trim()) return
    if (pending) save('POST', '', { kind:'comment', anchor:pending.anchor, body:draft })
    else if (editing) save('PATCH', '/' + editing, { body:draft })
  }}>
    <textarea aria-label="Comment" required maxlength="16000" bind:value={draft} {@attach node => { node.focus() }}></textarea>
    <button disabled={busy || !draft.trim()}>Save</button>
    <button type="button" onclick={() => { editing = ''; pending = null }}>Cancel</button>
  </form>
{/snippet}

<div class="annotated" bind:this={shell}>
  <div role="group" class="content" bind:this={content} onpointermove={hover} onpointerleave={() => hovered = ''}>
    {@render children?.()}
  </div>
  <div data-annotations>
    {#each layout as {row, rects, top, x, y} (row.id)}
      {#each rects as rect}
        <span class={['mark', {active: hovered === row.id, underline: row.kind === 'comment'}]}
          style:left={rect.left - offset.left + 'px'}
          style:top={rect.top - offset.top + 'px'}
          style:width={rect.width + 'px'} style:height={rect.height + 'px'}></span>
      {/each}
      {#if row.kind === 'comment'}
        {#if rects.length}
          <svg aria-hidden="true" class="connector">
            <line x1={x} y1={y} x2="100%" y2={top} stroke={hovered === row.id ? 'var(--ink)' : 'var(--rule)'} />
          </svg>
        {/if}
        <article class={{active: hovered === row.id}} style:top={top + 'px'} {@attach node => size(node, row.id)}
          onpointerenter={() => hovered = row.id} onpointerleave={() => hovered = ''}>
          {#if row.guest_name}<strong>{row.guest_name}</strong>{/if}
          {#if row.orphaned_at}<small>Orphaned</small>{/if}
          {#if editing === row.id}
            {@render form()}
          {:else}
            <p>{row.body}</p>
            {#if !row.guest_name}
              <button onclick={() => { pending = selection = null; editing = row.id; draft = row.body ?? '' }}>Edit</button>
            {/if}
            <button disabled={busy} onclick={() => save('DELETE', '/' + row.id)}>Delete</button>
          {/if}
        </article>
      {/if}
    {/each}
  </div>
  {#if selection || pending}
    <div class="toolbar" bind:this={toolbar} style:top={selectedTop + 'px'}>
      {#if pending}
        {@render form()}
      {:else}
        <button aria-label="Highlight" aria-keyshortcuts="Alt+H" onclick={highlight}>
          <svg viewBox="0 0 24 24"><path d="M4 20h16M6 15l10-11 4 4-10 11H6zM12 9l4 4"/></svg>
        </button>
        <button aria-label="Comment" aria-keyshortcuts="Alt+C" onclick={comment}>
          <svg viewBox="0 0 24 24"><path d="M3 4h18v13H9l-6 4z"/></svg>
        </button>
        <button aria-label="Copy link" aria-keyshortcuts="Alt+L" onclick={copy}>
          <svg viewBox="0 0 24 24"><path d="M9 15l6-6M8 11l-4 4a4 4 0 005 5l4-4M11 8l4-4a4 4 0 015 5l-4 4"/></svg>
        </button>
      {/if}
    </div>
  {/if}
  {#if error}<button class="retry" onclick={load}>Retry</button>{/if}
</div>

<style>
  .annotated { position:relative; display:grid; grid-template-columns:minmax(0,1fr) var(--comment-w); gap:var(--s-5) }
  .content { min-width:0; display:flex; flex-direction:column }
  .content:has(:global(.reader)) { height:75vh }
  .mark, .connector { position:absolute; pointer-events:none }
  .mark { background:var(--highlight); opacity:0.45 }
  .underline { background:none; border-bottom:var(--focus-w) solid var(--ink) }
  .mark.active { background:var(--highlight); opacity:0.7 }
  .connector { top:0; left:0; width:calc(100% - var(--comment-w)); height:100%; overflow:visible }
  article, .toolbar { position:absolute; right:0; width:var(--comment-w); padding:var(--s-3); background:var(--sheet); overflow-wrap:anywhere }
  article { border-top:var(--border) solid var(--rule) }
  article.active { background:var(--panel); border-color:var(--ink) }
  p { white-space:pre-wrap }
  .toolbar { box-shadow:var(--shadow-sheet); display:flex; z-index:1 }
  button { background:none; border:none; min-height:var(--control-h); min-width:var(--control-h); padding:0 var(--s-2); cursor:pointer }
  button:hover { background:var(--panel) }
  button svg { width:var(--s-5); height:var(--s-5); stroke:currentColor; stroke-width:1.6; fill:none; vertical-align:middle }
  form { width:100% }
  textarea { width:100%; font:inherit; color:inherit; background:var(--sheet); padding:var(--s-2); border:var(--border) solid var(--rule) }
  .retry { position:absolute; right:0; top:0; background:var(--panel) }
</style>
