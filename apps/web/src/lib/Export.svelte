<script lang="ts">
  import { onDestroy } from 'svelte'
  import type { Item } from './api'
  import { markdown, type Snapshot } from './documentExport'

  let { item }: { item: Item } = $props()
  const path = $derived('/api/items/' + item.id)
  const pdf = $derived(item.format === 'pdf')
  const stem = $derived(item.name.replace(/\.(pdf|md|markdown)$/i, ''))
  let modal: HTMLDialogElement
  let comments = $state(true)
  let busy = $state(false)
  let error = $state(false)
  let preview = $state('')
  let text = $state('')
  let closed = false

  function clear() {
    if (preview) URL.revokeObjectURL(preview)
    preview = ''
    text = ''
    error = false
  }
  onDestroy(() => { closed = true; clear() })

  async function get(url: string) {
    const response = await fetch(url)
    if (!response.ok) throw new Error('Export failed')
    return response
  }

  async function prepare() {
    clear()
    busy = true
    try {
      const snapshot: Snapshot = await (await get(path + '/annotations')).json()
      if (!comments) snapshot.annotations = snapshot.annotations.filter(a => a.kind !== 'comment')
      const content = path + '/content?version=' + encodeURIComponent(snapshot.version_id)
      let blob: Blob
      if (pdf) {
        const { annotatedPdf } = await import('./pdfExport')
        const file = await annotatedPdf(await (await get(content)).arrayBuffer(), snapshot.annotations)
        blob = new Blob([new Uint8Array(file)], { type: 'application/pdf' })
      } else {
        const source = item.format === 'md' && snapshot.version_id
          ? await (await get(content)).text() : '# ' + item.name
        text = markdown(source, snapshot, location.origin + '/#/cite/' + item.id)
        blob = new Blob([text], { type: 'text/markdown;charset=utf-8' })
      }
      if (!closed) preview = URL.createObjectURL(blob)
    } catch {
      error = true
    } finally {
      busy = false
    }
  }
</script>

<button onclick={() => modal.showModal()}>Export</button>
<dialog bind:this={modal} aria-label="Export" onclose={clear}>
  <header>
    <a href={path + '/content'} download={item.name}>Original</a>
    <label><input type="checkbox" bind:checked={comments} onchange={clear} disabled={busy} /> Comments</label>
    {#if preview}
      <a href={preview} download={stem + (pdf ? '-annotated.pdf' : '-annotated.md')}>Download</a>
    {:else}
      <button onclick={prepare} disabled={busy}>Preview {pdf ? 'PDF' : 'Markdown'}</button>
    {/if}
    <button aria-label="Close" onclick={() => modal.close()}>×</button>
  </header>
  {#if error}<p role="alert">Couldn’t prepare export</p>{/if}
  {#if preview}
    {#if pdf}
      <iframe title="PDF preview" src={preview}></iframe>
    {:else}
      <pre>{text}</pre>
    {/if}
  {/if}
</dialog>

<style>
  dialog { margin: auto; border: var(--border) solid var(--rule); background: var(--sheet); color: var(--ink); padding: var(--s-5); }
  header { display: flex; align-items: center; gap: var(--s-4); flex-wrap: wrap; }
  button, a { background: none; font: inherit; cursor: pointer; color: inherit; border: 0; min-height: var(--control-h); display: inline-flex; align-items: center; }
  iframe, pre { margin-top: var(--s-4); width: min(72vw, 60rem); height: 70vh; overflow: auto; white-space: pre-wrap; border: 0; overflow-wrap: anywhere; }
</style>
