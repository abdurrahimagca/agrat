<!-- Settings that are needed less often, behind their name. Opening a group closes the others with the same set. -->
<script lang="ts">
  import ChevronRight from '@lucide/svelte/icons/chevron-right'
  import type { Snippet } from 'svelte'

  let { title, set, children }: { title: string; set: string; children: Snippet } = $props()
</script>

<details name={set}>
  <summary><ChevronRight />{title}</summary>
  <div>{@render children()}</div>
</details>

<style>
  summary {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    min-height: var(--control-h);
    border-radius: var(--radius);
    list-style: none;
    cursor: pointer;
  }
  summary::-webkit-details-marker {
    display: none;
  }
  summary:hover {
    background: var(--hover);
  }
  summary :global(svg) {
    width: var(--icon-small);
    height: var(--icon-small);
    stroke-width: 2;
    color: var(--ink-3);
  }
  [open] summary :global(svg) {
    rotate: 90deg;
  }
  div {
    display: grid;
    padding-left: calc(var(--icon-small) + var(--s-2)); /* Below the name. */
  }
</style>
