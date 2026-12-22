<!-- One area of the sidebar (Inbox or Library): a title, a create button and the tree. -->
<script lang="ts">
  import type { Item } from './api'
  import NameInput from './NameInput.svelte'
  import Tree from './Tree.svelte'

  let {
    title,
    items,
    selectedId,
    onselect,
    createLabel,
    oncreate,
  }: {
    title: string
    items: Item[]
    selectedId?: string
    onselect: (item: Item) => void
    createLabel: string
    oncreate: (name: string) => Promise<void>
  } = $props()

  let creating = $state(false)
</script>

<section>
  <header>
    <h3>{title}</h3>
    <button class="btn" onclick={() => (creating = true)}>{createLabel}</button>
  </header>
  {#if creating}
    <NameInput label="Name" onsave={oncreate} onclose={() => (creating = false)} />
  {/if}
  <Tree {items} {selectedId} {onselect} />
</section>

<style>
  section {
    display: grid;
    gap: var(--s-2);
  }
  header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: var(--s-2);
  }
</style>
