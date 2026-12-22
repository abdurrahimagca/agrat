<!-- The menu that switches between spaces and creates new ones. -->
<script lang="ts">
  import Plus from '@lucide/svelte/icons/plus'
  import type { Space } from './api'
  import NameInput from './NameInput.svelte'
  import Menu from './ui/Menu.svelte'

  let {
    spaces,
    open,
    onopen,
    oncreate,
  }: {
    spaces: Space[]
    open: Space
    onopen: (id: string) => void
    oncreate: (name: string) => Promise<void>
  } = $props()

  let creating = $state(false)
</script>

<nav aria-label="Spaces">
  {#if creating}
    <NameInput label="Space name" onsave={oncreate} onclose={() => (creating = false)} />
  {:else}
    <Menu
      label={open.name}
      choices={spaces.map((space) => ({ value: space.id, label: space.name }))}
      chosen={open.id}
      onchoose={onopen}
      groups={[[{ label: 'New space', icon: Plus, onselect: () => (creating = true) }]]}
    />
  {/if}
</nav>
