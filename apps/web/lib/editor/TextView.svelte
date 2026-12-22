<!-- A text file or a note, to read or to write. A note opens ready to write in. -->
<script lang="ts">
  import type { Item } from '../api'
  import Reader from '../reader/Reader.svelte'

  let { file }: { file: Item } = $props()

  // svelte-ignore state_referenced_locally
  let writing = $state(file.kind === 'note')
  let asked = $state(false) // Whether the user chose to write.
</script>

{#if writing}
  {#await import('./Editor.svelte') then { default: Editor }}
    <Editor {file} autofocus={asked} onread={() => (writing = false)} />
  {/await}
{:else}
  <Reader {file} onwrite={() => (writing = asked = true)} />
{/if}
