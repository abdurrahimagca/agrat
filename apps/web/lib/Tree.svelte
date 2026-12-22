<!-- What's in one folder, or at the top of an area. Each open folder renders another Tree inside it. -->
<script lang="ts">
  import type { Item } from './api'
  import { dropZone } from './drop'
  import FolderRow from './FolderRow.svelte'
  import { titleOf } from './formats'
  import { sidebar } from './sidebar.svelte'
  import Tree from './Tree.svelte'

  let {
    items,
    parentId = null,
    openId,
    onopen,
    ondrop,
  }: {
    items: Item[]
    parentId?: string | null
    /** The open file. */
    openId?: string
    onopen: (item: Item) => void
    ondrop: (files: File[], folderId: string) => void
  } = $props()

  const inside = (id: string | null) => items.filter((i) => i.parent_id === id)
</script>

<ul>
  {#each inside(parentId) as item (item.id)}
    {#if item.kind === 'folder'}
      <li {@attach dropZone((files) => ondrop(files, item.id))}>
        <FolderRow id={item.id} name={item.name} count={inside(item.id).length} />
        {#if sidebar.isOpen(item.id)}
          <Tree {items} parentId={item.id} {openId} {onopen} {ondrop} />
        {/if}
      </li>
    {:else}
      <li>
        <button class="tree-row" title={item.name} aria-current={item.id === openId || undefined} onclick={() => onopen(item)}>
          <span class="cut">{titleOf(item.name)}</span>
        </button>
      </li>
    {/if}
  {/each}
</ul>

<style>
  ul {
    position: relative;
    list-style: none;
    padding-left: var(--s-4);
  }
  /* The guide, below the middle of the folder's chevron. */
  ul::before {
    content: '';
    position: absolute;
    inset-block: 0;
    left: var(--s-3);
    border-left: var(--border) solid var(--rule);
  }
  button {
    /* As far in as the name of a folder, past its chevron. */
    padding: 0 var(--s-2) 0 calc(var(--s-1) + var(--icon-small) + var(--s-2));
  }
  [aria-current] {
    background: var(--active);
    font-weight: var(--weight-semibold);
  }
</style>
