<!-- A document's chapters. The one being read is marked. -->
<script lang="ts" generics="Item extends { label: string; page?: number | null; subitems?: Item[] }">
  import Contents from './Contents.svelte'

  let { items, current, onopen }: { items: Item[]; current?: Item; onopen: (item: Item) => void } = $props()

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
        <span>{item.label.trim()}</span>
        {#if item.page}<span class="meta">{item.page}</span>{/if}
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
    gap: var(--s-3);
    text-align: left;
    line-height: var(--leading-snug);
  }
  span:first-child {
    flex: 1;
    overflow-wrap: anywhere;
  }
  [aria-current] {
    background: var(--active);
    font-weight: var(--weight-semibold);
  }
</style>
