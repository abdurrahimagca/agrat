<!-- The files being uploaded, with their progress or what went wrong. -->
<script lang="ts">
  import type { Uploads } from './uploads.svelte'

  let { uploads }: { uploads: Uploads } = $props()
</script>

{#if uploads.list.length}
  <ul aria-label="Uploads">
    {#each uploads.list as upload (upload)}
      <li>
        <span class="name">{upload.file.name}</span>
        {#if upload.error}
          <button class="btn" onclick={() => uploads.start(upload)}>Retry</button>
          <button class="btn" onclick={() => uploads.dismiss(upload)}>Dismiss</button>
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
