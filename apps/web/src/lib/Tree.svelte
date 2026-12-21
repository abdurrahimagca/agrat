<script lang="ts">
  import type { Item } from './api'
  import Empty from './Empty.svelte'
  import Tree from './Tree.svelte'

  let {
    items,
    parentId = null,
    selectedId,
    onselect,
  }: {
    items: Item[]
    parentId?: string | null
    selectedId: string | null
    onselect: (item: Item) => void
  } = $props()

  const children = $derived(items.filter((i) => i.parent_id === parentId))
  let collapsed = $state<Record<string, boolean>>({})
  const isOpen = (item: Item) => item.kind === 'folder' && !collapsed[item.id]
</script>

{#if children.length}
  <ul class="tree" role={parentId ? 'group' : 'tree'}>
    {#each children as item (item.id)}
      <li role="treeitem" aria-selected={item.id === selectedId} aria-expanded={item.kind === 'folder' ? isOpen(item) : undefined}>
        <button
          data-folder={item.kind === 'folder' ? item.id : item.parent_id}
          class={["row", { active: item.id === selectedId }]}
          onclick={() => {
            if (item.kind === 'folder' && item.id === selectedId) collapsed[item.id] = isOpen(item)
            onselect(item)
          }}
        >
          {item.name}
        </button>
        {#if isOpen(item)}
          <Tree {items} parentId={item.id} {selectedId} {onselect} />
        {/if}
      </li>
    {/each}
  </ul>
{:else if parentId}
  <Empty label="Empty folder"/>
{/if}

<style>
  .tree {
    list-style: none;
    border-left: var(--border) solid var(--rule);
    margin-left: var(--s-3);
  }
  li {
    position: relative;
    padding-left: var(--s-5);
  }
  li::before {
    content: '';
    position: absolute;
    left: 0;
    top: calc(var(--control-h) / 2);
    width: var(--s-3);
    border-top: var(--border) solid var(--rule);
  }
  .row {
    display: block;
    width: 100%;
    min-height: var(--control-h);
    padding: 0 var(--s-2);
    border: 0;
    border-radius: var(--radius);
    background: none;
    text-align: left;
    cursor: pointer;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .row:hover {
    background: var(--paper);
  }
  .row.active {
    font-weight: var(--weight-semibold);
    text-decoration: underline;
    text-underline-offset: var(--s-1);
  }
</style>
