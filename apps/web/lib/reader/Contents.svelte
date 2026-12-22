<!-- A book's chapters. The one being read is marked. -->
<script lang="ts">
  import type { TocItem } from 'foliate-js/view.js'
  import Contents from './Contents.svelte'

  let { items, current, onopen }: { items: TocItem[]; current?: TocItem; onopen: (item: TocItem) => void } = $props()

  /** Brings the current chapter into view when the list opens. */
  const reveal = (button: HTMLElement) => button.scrollIntoView({ block: 'center' })
</script>

<ul>
  {#each items as item (item)}
    <li>
      <button
        class="btn"
        aria-current={item === current || undefined}
        onclick={() => onopen(item)}
        {@attach item === current && reveal}
      >
        {item.label.trim()}
      </button>
      {#if item.subitems?.length}
        <Contents items={item.subitems} {current} {onopen} />
      {/if}
    </li>
  {/each}
</ul>

<style>
  ul {
    list-style: none;
  }
  ul :global(ul) {
    padding-left: var(--s-4);
  }
  button {
    width: 100%;
    padding: var(--s-2) var(--s-3);
    text-align: left;
    line-height: var(--leading-snug);
  }
  [aria-current] {
    font-weight: var(--weight-semibold);
    text-decoration: underline;
    text-underline-offset: var(--s-1);
  }
</style>
