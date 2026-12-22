<!-- The line of a folder or a whole area in the sidebar. A click opens or closes it, and a closed one shows its item count. -->
<script lang="ts">
  import ChevronRight from '@lucide/svelte/icons/chevron-right'
  import { sidebar } from './sidebar.svelte'

  let { id, name, count, isArea = false }: { id: string; name: string; count: number; isArea?: boolean } = $props()

  const open = $derived(sidebar.isOpen(id))
</script>

<button class={['tree-row', { area: isArea }]} title={name} aria-expanded={open} onclick={() => sidebar.toggleFolder(id)}>
  <ChevronRight />
  <span class="cut">{name}</span>
  {#if !open && count}<span class="meta">{count}</span>{/if}
</button>

<style>
  button {
    padding: 0 var(--s-2) 0 var(--s-1);
  }
  .area {
    font-weight: var(--weight-semibold);
  }
  .cut {
    flex: 1;
  }
  button :global(svg) {
    width: var(--icon-small);
    height: var(--icon-small);
    stroke-width: 2;
    color: var(--ink-3);
  }
  [aria-expanded='true'] :global(svg) {
    rotate: 90deg;
  }
</style>
