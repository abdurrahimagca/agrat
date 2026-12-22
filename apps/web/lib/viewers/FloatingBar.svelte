<!-- A thin bar over the document, for what's needed now and then. It shows when the pointer nears the bottom. -->
<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { Controls } from './controls.svelte'

  let { controls, children }: { controls: Controls; children: Snippet } = $props()
</script>

<div class={['bar', { hidden: !controls.bar }]}>{@render children()}</div>

<style>
  .bar {
    /* Thinner than other controls, because it covers the document. */
    --control-h: var(--control-h-small);
    --icon: var(--icon-small);
    position: absolute;
    inset: auto var(--s-4) var(--s-4);
    z-index: 1;
    display: flex;
    align-items: center;
    width: fit-content;
    max-width: calc(100% - 2 * var(--s-4));
    height: var(--s-7);
    margin-inline: auto;
    padding: 0 var(--s-1);
    background: var(--sheet);
    border: var(--border) solid var(--rule);
    border-radius: var(--radius);
    transition: opacity 150ms;
  }
  /* Still there for the keyboard, which brings it back. */
  .hidden:not(:has(:focus-visible)) {
    opacity: 0;
    pointer-events: none;
  }
</style>
