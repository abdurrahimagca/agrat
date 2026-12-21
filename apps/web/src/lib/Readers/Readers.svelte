<script lang="ts">
  import type { Item } from '../api'
  import Pdf from './Pdf.svelte'
  import Epub from './Epub.svelte'
  let { item, src }: { item: Item & {version?:string}; src?: string } = $props()
  const url = $derived(src ?? '/api/items/' + encodeURIComponent(item.id) + '/content' + (item.version ? '?version=' + encodeURIComponent(item.version) : ''))
  const type = $derived(item.format?.toLowerCase() || item.name.split('.').pop()?.toLowerCase())
</script>

{#key url}
  {#if type === 'pdf' || type === 'application/pdf'}
    <Pdf {url} itemId={item.id} />
  {:else if type === 'epub' || type === 'application/epub+zip'}
    <Epub {url} itemId={item.id} />
  {/if}
{/key}

<style>
  :global(.reader) { display: flex; flex-direction: column; min-height: 0; flex: 1; }
  :global(.reader nav) { display: flex; align-items: center; justify-content: center; gap: var(--s-2); padding-bottom: var(--s-2); }
  :global(.reader nav :is(button,select,input)) {
    min-height: var(--control-h); min-width: var(--control-h);
    border: none; font: inherit; color: inherit; background: var(--sheet);
    border-radius: var(--radius); text-align: center; cursor: pointer;
  }
  :global(.reader nav :is(button,select,input):hover) { background: var(--panel); }
  :global(.reader nav button:disabled) { color: var(--ink-3); cursor: default; }
</style>
