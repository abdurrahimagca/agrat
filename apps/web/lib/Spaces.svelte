<!-- A button for each space, and one to create another. -->
<script lang="ts">
  import type { Space } from './api'
  import NameInput from './NameInput.svelte'

  let {
    spaces,
    openId,
    onopen,
    oncreate,
  }: {
    spaces: Space[]
    openId: string
    onopen: (id: string) => void
    oncreate: (name: string) => Promise<void>
  } = $props()

  let creating = $state(false)
</script>

<nav aria-label="Spaces">
  {#each spaces as space (space.id)}
    <button class="btn" aria-pressed={space.id === openId} onclick={() => onopen(space.id)}>{space.name}</button>
  {/each}

  {#if creating}
    <NameInput label="Space name" onsave={oncreate} onclose={() => (creating = false)} />
  {:else}
    <button class="btn" aria-label="New space" onclick={() => (creating = true)}>+</button>
  {/if}
</nav>

<style>
  nav {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-1);
  }
</style>
