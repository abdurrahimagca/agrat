<!-- The files being uploaded, each with a thin line for how much was sent, and what stopped. -->
<script lang="ts">
  import RotateCw from '@lucide/svelte/icons/rotate-cw'
  import X from '@lucide/svelte/icons/x'
  import { titleOf } from './formats'
  import IconButton from './ui/IconButton.svelte'
  import type { Upload, Uploads } from './uploads.svelte'

  let { uploads }: { uploads: Uploads } = $props()

  const percent = (upload: Upload) => `${Math.round(upload.sent * 100)}%`

  function status(upload: Upload) {
    if (upload.state === 'too large') return 'Too large'
    // Everything arrived, but the server didn't take it.
    if (upload.state === 'stopped') return upload.sent < 1 ? `Stopped at ${percent(upload)}` : "Couldn't save"
    if (upload.state === 'waiting') return 'Waiting'
    return upload.sent < 1 ? percent(upload) : 'Saving'
  }
</script>

{#if uploads.list.length}
  <ul aria-label="Uploads">
    {#each uploads.list as upload (upload)}
      <li class={{ failed: upload.failed }}>
        <div class="row">
          <div class="text">
            <div class="cut" title={upload.file.name}>{titleOf(upload.file.name)}</div>
            <div class="meta" role={upload.failed ? 'alert' : undefined}>{status(upload)}</div>
          </div>
          {#if upload.state === 'stopped'}
            <IconButton icon={RotateCw} label="Retry" onclick={() => uploads.retry(upload)} />
          {/if}
          <IconButton icon={X} label="Cancel" onclick={() => uploads.cancel(upload)} />
        </div>
        <div class="line"><div style:width={percent(upload)}></div></div>
      </li>
    {/each}
  </ul>
{/if}

<style>
  ul {
    flex: none;
    max-height: 40%;
    overflow-y: auto;
    padding: var(--s-2) var(--s-2) var(--s-2) var(--s-5);
    border-top: var(--border) solid var(--rule);
    list-style: none;
  }
  li {
    padding: var(--s-1) 0 var(--s-2);
  }
  .row {
    display: flex;
    align-items: center;
  }
  .text {
    flex: 1;
    min-width: 0;
    padding-right: var(--s-2);
    line-height: var(--leading-snug);
  }
  .failed .meta {
    color: var(--ink);
  }
  .line {
    margin: var(--s-1) var(--s-3) 0 0;
    background: var(--rule);
  }
  .line div {
    height: var(--focus-w);
    background: var(--brand);
  }
  .failed .line div {
    background: var(--ink-3);
  }
</style>
