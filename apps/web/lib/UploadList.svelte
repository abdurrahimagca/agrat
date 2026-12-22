<!-- The files being uploaded, with their progress or what went wrong. -->
<script lang="ts">
  import RotateCw from '@lucide/svelte/icons/rotate-cw'
  import X from '@lucide/svelte/icons/x'
  import IconButton from './ui/IconButton.svelte'
  import type { Uploads } from './uploads.svelte'

  let { uploads }: { uploads: Uploads } = $props()
</script>

{#if uploads.list.length}
  <ul aria-label="Uploads">
    {#each uploads.list as upload (upload)}
      <li>
        <span class="name">{upload.file.name}</span>
        {#if upload.error}
          <IconButton icon={RotateCw} label="Retry" onclick={() => uploads.start(upload)} />
          <IconButton icon={X} label="Dismiss" onclick={() => uploads.dismiss(upload)} />
          <span class="meta error" role="alert">{upload.error}</span>
        {:else}
          <span class="meta">{Math.round(upload.sent * 100)}%</span>
        {/if}
      </li>
    {/each}
  </ul>
{/if}

<style>
  ul {
    list-style: none;
    display: grid;
    gap: var(--s-2);
  }
  li {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto auto;
    align-items: center;
  }
  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .error {
    grid-column: 1 / -1;
  }
</style>
