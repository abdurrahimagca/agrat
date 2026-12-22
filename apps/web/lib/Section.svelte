<!-- One area of the sidebar (Inbox or Library): a title, a menu to add things and the tree. Files can be dropped on it. -->
<script lang="ts">
  import Plus from '@lucide/svelte/icons/plus'
  import Upload from '@lucide/svelte/icons/upload'
  import type { Component } from 'svelte'
  import type { Item, NewItem } from './api'
  import { dropZone } from './drop'
  import NameInput from './NameInput.svelte'
  import Tree from './Tree.svelte'
  import Menu from './ui/Menu.svelte'

  let {
    title,
    items,
    selectedId,
    onselect,
    creatable,
    oncreate,
    onupload,
    ondrop,
  }: {
    title: string
    items: Item[]
    selectedId?: string
    onselect: (item: Item) => void
    /** What can be made here, besides uploading files. */
    creatable: { kind: NewItem['kind']; label: string; icon: Component }[]
    oncreate: (kind: NewItem['kind'], name: string) => Promise<void>
    /** Files picked with the button. */
    onupload: (files: File[]) => void
    /** Files dropped on a folder, or outside every folder. */
    ondrop: (files: File[], folderId: string | null) => void
  } = $props()

  let creating = $state<NewItem['kind'] | null>(null) // What's being named.
  let picker: HTMLInputElement

  function onpick() {
    onupload([...(picker.files ?? [])])
    picker.value = '' // So picking the same file again counts as a change.
  }
</script>

<section {@attach dropZone((files) => ondrop(files, null))}>
  <header>
    <h3>{title}</h3>
    <Menu
      label="Add to {title}"
      icon={Plus}
      actions={[
        ...creatable.map(({ kind, label, icon }) => ({ label, icon, onselect: () => (creating = kind) })),
        { label: 'Upload files', icon: Upload, onselect: () => picker.click() },
      ]}
    />
    <input type="file" multiple hidden bind:this={picker} onchange={onpick} />
  </header>
  {#if creating}
    <NameInput label="Name" onsave={(name) => oncreate(creating!, name)} onclose={() => (creating = null)} />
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
