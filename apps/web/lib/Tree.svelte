<!-- The children of one folder, or the top level. Each open folder renders another Tree inside it. -->
<script lang="ts">
  import type { Item } from './api'
  import { dropZone } from './drop'
  import Tree from './Tree.svelte'

  let {
    items,
    parentId = null,
    selectedId,
    onselect,
    ondrop,
  }: {
    items: Item[]
    parentId?: string | null
    selectedId?: string
    onselect: (item: Item) => void
    ondrop: (files: File[], folderId: string) => void
  } = $props()

  const children = $derived(items.filter((i) => i.parent_id === parentId))
  let collapsed = $state<Record<string, boolean>>({})

  const isFolder = (item: Item) => item.kind === 'folder'
  const isOpen = (item: Item) => isFolder(item) && !collapsed[item.id]

  /** Clicking a folder that's already selected opens or closes it. */
  function click(item: Item) {
    if (isFolder(item) && item.id === selectedId) collapsed[item.id] = isOpen(item)
    onselect(item)
  }
</script>

{#if children.length}
  <ul class="tree" role={parentId ? 'group' : 'tree'}>
    {#each children as item (item.id)}
      <li
        role="treeitem"
        aria-selected={item.id === selectedId}
        aria-expanded={isFolder(item) ? isOpen(item) : undefined}
        {@attach isFolder(item) && dropZone((files) => ondrop(files, item.id))}
      >
        <button class={['row', { active: item.id === selectedId }]} onclick={() => click(item)}>{item.name}</button>
        {#if isOpen(item)}
          <Tree {items} parentId={item.id} {selectedId} {onselect} {ondrop} />
        {/if}
      </li>
    {/each}
  </ul>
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
