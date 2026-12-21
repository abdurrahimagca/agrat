<script lang="ts">
  import { onMount } from 'svelte'
  import type { Item } from '../api'
  import { formatOf, parseCSV, rowWindow, sheet } from './documents'

  let { item, src, ontext }: { item: Item; src?: string; ontext?: (text: string) => void } = $props()
  const format = $derived(formatOf(item))
  let rows = $state.raw<string[][]>([])
  let offset = $state(0)
  let height = $state(0)
  let size = $state(40)
  let visible = $derived(rowWindow(offset, height, rows.length, size))
  let image = $state('')
  let zoom = $state(100)
  let srcdoc = $state('')
  let failed = $state(false)
  let host: HTMLElement

  onMount(() => {
    const controller = new AbortController()
    const { signal } = controller
    async function load() {
      if (!['html', 'docx', 'csv', 'image'].includes(format ?? '')) return
      const response = await fetch(src ?? '/api/items/' + encodeURIComponent(item.id) + '/content', { signal })
      if (!response.ok) throw new Error(response.statusText)
      let text: string
      if (format === 'image') {
        const blob = await response.blob()
        signal.throwIfAborted()
        image = URL.createObjectURL(blob)
        text = item.name
      } else if (format === 'csv') {
        size = parseFloat(getComputedStyle(host).getPropertyValue('--s-7'))
        rows = parseCSV(await response.text())
        text = rows.map(row => row.join('\t')).join('\n')
      } else {
        const html = format === 'html' ? await response.text()
          : (await (await import('mammoth/mammoth.browser.min.js')).default.convertToHtml({ arrayBuffer: await response.arrayBuffer() })).value
        const page = await sheet(html)
        srcdoc = page.srcdoc
        text = page.text
      }
      signal.throwIfAborted()
      ontext?.(text)
      host.dispatchEvent(new CustomEvent('agrat:text', { bubbles: true, detail: { itemId: item.id, text } }))
    }
    load().catch(() => { if (!signal.aborted) failed = true })
    return () => {
      controller.abort()
      if (image) URL.revokeObjectURL(image)
    }
  })
</script>

<section bind:this={host} aria-label={item.name}>
  {#if failed}
    <p role="alert">Preview unavailable</p>
  {:else if srcdoc}
    <iframe sandbox="" title={item.name} {srcdoc}></iframe>
  {:else if format === 'csv'}
    <div class="scroll" bind:clientHeight={height} onscroll={e => offset = e.currentTarget.scrollTop}>
      <table aria-rowcount={rows.length} data-anchor-kind="csv">
        <tbody>
          <tr aria-hidden="true" style:height={visible.start * size + 'px'}></tr>
          {#each rows.slice(visible.start, visible.end) as row, i (visible.start + i)}
            <tr aria-rowindex={visible.start + i + 1}>
              <th scope="row">{visible.start + i + 1}</th>
              {#each row as cell, j}
                <td data-row={visible.start + i} data-col={j}>{cell}</td>
              {/each}
            </tr>
          {/each}
          <tr aria-hidden="true" style:height={(rows.length - visible.end) * size + 'px'}></tr>
        </tbody>
      </table>
    </div>
  {:else if image}
    <nav aria-label="Zoom">
      <button aria-label="Zoom out" disabled={zoom <= 25} onclick={() => zoom -= 25}>−</button>
      <button aria-label="Reset zoom" onclick={() => zoom = 100}>{zoom}%</button>
      <button aria-label="Zoom in" disabled={zoom >= 400} onclick={() => zoom += 25}>+</button>
    </nav>
    <div class="scroll">
      <img src={image} alt={item.name} style:width={zoom + '%'} onerror={() => failed = true} />
    </div>
  {/if}
</section>

<style>
  section { display: flex; flex: 1; flex-direction: column; min-height: 0; }
  iframe, .scroll { flex: 1; border: none; overflow: auto; }
  table { border-spacing: 0; white-space: nowrap; min-width: 100%; }
  td, th { height: var(--control-h); padding: 0 var(--s-3); border-bottom: var(--border) solid var(--rule); }
  th { position: sticky; left: 0; background: var(--panel); font-weight: var(--weight-medium); }
  nav { align-self: center; }
  button { min-width: var(--control-h); min-height: var(--control-h); background: none; border: none; cursor: pointer; }
  button:hover { background: var(--paper); }
  img { display: block; margin: auto; }
</style>
