<!-- One area of the sidebar, Inbox or Library, with its tree. Files can be dropped on it. -->
<script lang="ts">
  import type { Item } from './api'
  import { dropZone } from './drop'
  import FolderRow from './FolderRow.svelte'
  import { sidebar } from './sidebar.svelte'
  import Tree from './Tree.svelte'

  let {
    area,
    name,
    items,
    openId,
    onopen,
    ondrop,
  }: {
    area: Item['area']
    name: string
    items: Item[]
    openId?: string
    onopen: (item: Item) => void
    /** Files dropped on a folder, or outside every folder. */
    ondrop: (files: File[], folderId: string | null) => void
  } = $props()

  const count = $derived(items.filter((item) => !item.parent_id).length)
</script>

<section {@attach dropZone((files) => ondrop(files, null))}>
  <FolderRow id={area} {name} {count} isArea />
  {#if sidebar.isOpen(area)}
    <Tree {items} {openId} {onopen} {ondrop} />
  {/if}
</section>
