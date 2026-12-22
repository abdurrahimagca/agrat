<!-- One area of the sidebar (Inbox or Library): a title, buttons to add things and the tree. Files can be dropped on it. -->
<script lang="ts">
  import type { Item } from './api'
  import { dropZone } from './drop'
  import NameInput from './NameInput.svelte'
  import Tree from './Tree.svelte'
  import UploadButton from './UploadButton.svelte'

  let {
    title,
    items,
    selectedId,
    onselect,
    createLabel,
    oncreate,
    onupload,
    ondrop,
  }: {
    title: string
    items: Item[]
    selectedId?: string
    onselect: (item: Item) => void
    createLabel: string
    oncreate: (name: string) => Promise<void>
    /** Files picked with the button. */
    onupload: (files: File[]) => void
    /** Files dropped on a folder, or outside every folder. */
    ondrop: (files: File[], folderId: string | null) => void
  } = $props()

  let creating = $state(false)
</script>

<section {@attach dropZone((files) => ondrop(files, null))}>
  <header>
    <h3>{title}</h3>
    <button class="btn" onclick={() => (creating = true)}>{createLabel}</button>
    <UploadButton onfiles={onupload} />
  </header>
  {#if creating}
    <NameInput label="Name" onsave={oncreate} onclose={() => (creating = false)} />
  {/if}
  <Tree {items} {selectedId} {onselect} {ondrop} />
</section>

<style>
  section {
    display: grid;
    grid-template-columns: minmax(0, 1fr); /* Long file names are cut off instead of widening the sidebar. */
    gap: var(--s-2);
  }
  header {
    display: flex;
    align-items: center;
  }
  h3 {
    margin-right: auto;
  }
</style>
