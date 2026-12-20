<script lang="ts">
  import { onMount, untrack, type Snippet } from 'svelte'
  import { draw, sample, touches, type Mark, type Box, type Stroke } from './ink'

  let { itemId, children }: { itemId: string; children?: Snippet } = $props()
  const id = untrack(() => itemId)
  const key = 'agrat.mode.' + id
  const modes = ['Original', 'Annotated', 'Canvas']
  const endpoint = '/api/items/' + encodeURIComponent(id) + '/annotations'
  const saved = localStorage.getItem(key)
  let mode = $state(saved && modes.includes(saved) ? saved : 'Annotated')
  const actions = ['Pen', 'Erase'] as const
  let tool = $state<'Pen' | 'Erase' | null>(null)
  let page: HTMLDivElement
  let boxes = $state<Box[]>([])
  let marks = $state<Mark[]>([])
  let draft = $state<Mark | null>(null)
  let pointer: number | undefined
  let history = $state<{ action: 'add' | 'remove'; mark: Mark }[]>([])
  let busy = $state(true)
  let error = $state(false)
  let ready = $state(false)

  async function load() {
    busy = true
    try {
      const response = await fetch(endpoint)
      if (!response.ok) throw new Error()
      const data = await response.json()
      const list: Mark[] = []
      for (const row of data.annotations) {
        if (row.kind !== 'ink' || row.orphaned_at) continue
        list.push({ id: row.id, page: row.anchor.page, stroke: JSON.parse(row.body) })
      }
      marks = list
      ready = true
      error = false
    } catch {
      error = true
    } finally {
      busy = false
    }
  }

  // Serialize writes to keep server IDs and undo entries in the same order.
  async function change(action: 'add' | 'remove', mark: Mark, undo = false) {
    if (busy || !ready) return
    busy = true
    try {
      if (action === 'add') {
        const res = await fetch(endpoint, {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ kind: 'ink', anchor: { kind: 'page', page: mark.page },
            body: JSON.stringify(mark.stroke) }),
        })
        if (!res.ok) throw new Error()
        mark.id = (await res.json()).id
        marks.push(mark)
      } else {
        const res = await fetch(endpoint + '/' + mark.id, { method: 'DELETE' })
        if (!res.ok) throw new Error()
        marks = marks.filter(m => m.id !== mark.id)
      }
      if (undo) history.pop()
      else history.push({ action, mark })
      error = false
    } catch {
      error = true
    } finally {
      busy = false
    }
  }

  function undo() {
    const entry = history.at(-1)
    if (entry) change(entry.action === 'add' ? 'remove' : 'add', entry.mark, true)
  }

  onMount(() => {
    load()
    let frame = 0
    const measure = () => {
      frame = 0
      const origin = page.getBoundingClientRect()
      // PDF viewers keep empty layout placeholders for offscreen pages.
      // Never allocate a bitmap for every page of a large document.
      const pages = [...page.querySelectorAll<HTMLElement>('[data-page]')]
      boxes = (pages.length ? pages.filter(node => node.childElementCount) : [page]).map(node => {
        const rect = node.getBoundingClientRect()
        return { page: Number(node.dataset.page ?? 1), left: rect.left - origin.left,
          top: rect.top - origin.top, width: rect.width, height: rect.height }
      }).filter(box => box.width > 0 && box.height > 0)
    }
    const schedule = () => { frame ||= requestAnimationFrame(measure) }
    const resize = new ResizeObserver(schedule)
    resize.observe(page)
    const mutation = new MutationObserver(schedule)
    mutation.observe(page, { subtree: true, attributes: true, childList: true })
    page.addEventListener('scroll', schedule, true)
    schedule()
    return () => {
      resize.disconnect()
      mutation.disconnect()
      page.removeEventListener('scroll', schedule, true)
      cancelAnimationFrame(frame)
    }
  })

  function matching(box: Box, surface: Stroke['surface']) {
    return marks.filter(m => m.page === box.page && m.stroke.surface === surface)
  }

  function paint(node: HTMLCanvasElement, box: Box, surface: Stroke['surface']) {
    const ctx = node.getContext('2d')
    if (!ctx) return
    const scale = Math.min(2, devicePixelRatio, Math.sqrt(4000000 / (box.width * box.height)))
    node.width = Math.round(box.width * scale)
    node.height = Math.round(box.height * scale)
    ctx.scale(scale, scale)
    ctx.strokeStyle = getComputedStyle(node).color
    for (const mark of matching(box, surface)) draw(ctx, mark.stroke, box)
    if (draft?.page === box.page && draft.stroke.surface === surface) draw(ctx, draft.stroke, box)
  }

  function start(e: PointerEvent, box: Box, surface: Stroke['surface']) {
    if (busy || !ready || !tool || pointer !== undefined || e.button !== 0) return
    const target = e.currentTarget as HTMLCanvasElement
    const point = sample(e, target.getBoundingClientRect())
    if (tool === 'Erase') {
      const hit = matching(box, surface).reverse().find(m => touches(m.stroke, point, box))
      if (hit) change('remove', hit)
      return
    }
    target.setPointerCapture(e.pointerId)
    pointer = e.pointerId
    draft = { id: '', page: box.page, stroke: { points: [point], width: Math.min(1, 2 / box.width), surface } }
  }

  function move(e: PointerEvent) {
    if (!draft || pointer !== e.pointerId) return
    const rect = (e.currentTarget as HTMLCanvasElement).getBoundingClientRect()
    const events = e.getCoalescedEvents?.()
    for (const p of events?.length ? events : [e]) {
      if (draft.stroke.points.length < 10000) draft.stroke.points.push(sample(p, rect))
    }
  }

  function end(e: PointerEvent) {
    if (!draft || pointer !== e.pointerId) return
    if (e.type === 'pointerup') change('add', draft)
    draft = null
    pointer = undefined
  }
</script>

<div class="drawing" data-view-mode={mode}>
  <div class="tools">
    <select aria-label="View mode" bind:value={mode} onchange={e => {
      tool = null
      localStorage.setItem(key, e.currentTarget.value)
    }}>
      {#each modes as value}<option>{value}</option>{/each}
    </select>
    {#if mode !== 'Original'}
      {#each actions as action}
        <button disabled={!ready} aria-pressed={tool === action}
          onclick={() => tool = tool === action ? null : action}>{action}</button>
      {/each}
      <button disabled={!history.length || busy} onclick={undo}>Undo</button>
      {#if error}<button disabled={busy} onclick={load}>Retry</button>{/if}
    {/if}
  </div>
  <div class={['spread', {wide: mode === 'Canvas'}]}>
    <div class="page" bind:this={page}>{@render children?.()}</div>
    {#each (mode === 'Canvas' ? ['page','sketch'] : ['page']) as side}
      <div class={['layer', {sketch: side === 'sketch'}]}>
        {#if mode !== 'Original'}
          {#each boxes as box (box.page)}
            <canvas aria-label={side + ' ' + box.page}
              style:left={box.left + 'px'} style:top={box.top + 'px'}
              style:width={box.width + 'px'} style:height={box.height + 'px'}
              class={{active: !!tool}} {@attach node => paint(node, box, side as Stroke['surface'])}
              onpointerdown={e => start(e, box, side as Stroke['surface'])}
              onpointermove={move} onpointerup={end} onpointercancel={end} onlostpointercapture={end}
            ></canvas>
          {/each}
        {/if}
      </div>
    {/each}
  </div>
</div>

<style>
  .tools { display:flex; gap:var(--s-2); align-items:center; flex-wrap:wrap; margin-bottom:var(--s-4) }
  select, button { font:inherit; color:inherit; min-height:var(--control-h); padding:0 var(--s-4);
    background:var(--sheet); border:var(--border) solid var(--rule); border-radius:var(--radius); cursor:pointer }
  button[aria-pressed=true] { background:var(--ink); color:var(--on-ink) }
  button:disabled { color:var(--ink-3); cursor:default }
  .spread { display:grid; grid-template-columns:minmax(0,1fr); gap:var(--s-4) }
  .spread.wide { grid-template-columns:repeat(2,minmax(0,1fr)) }
  .page, .layer { grid-area:1/1; position:relative; min-width:0 }
  .page { min-height:70vh }
  .layer { pointer-events:none; overflow:hidden }
  .layer.sketch { grid-column:2; background:var(--canvas) }
  canvas { position:absolute }
  canvas.active { pointer-events:auto; touch-action:none; cursor:crosshair }
  [data-view-mode=Original] :global([data-annotations]) { display:none }
</style>
