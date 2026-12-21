<script lang="ts">
  import { request, type Item } from './api'
  let { item }: { item: Item } = $props()
  let dialog: HTMLDialogElement
  let password = $state('')
  let annotations = $state(true)
  let download = $state(false)
  let comments = $state(false)
  let expires = $state('')
  let url = $state('')
  let error = $state('')
  let busy = $state(false)
  async function create() {
    busy = true
    error = ''
    try {
      const result = await request<{ slug: string }>('/shares', {
        method: 'POST',
        body: JSON.stringify({
          item: item.id,
          password,
          annotations,
          download,
          comments,
          expires: expires ? Date.parse(expires) : null,
        }),
      })
      url = location.origin + '/share/' + result.slug
    } catch {
      error = 'Cannot create link'
    } finally {
      busy = false
    }
  }
</script>

<button class="action" onclick={() => dialog.showModal()}>Share</button>
<dialog
  class="account"
  aria-label="Share"
  bind:this={dialog}
  onclose={() => {
    password = url = error = ''
  }}
>
  <header>
    <h2>{item.name}</h2>
    <button onclick={() => dialog.close()}>Close</button>
  </header>
  {#if url}
    <input aria-label="Share link" readonly value={url} onclick={(e) => e.currentTarget.select()} />
    <button onclick={() => navigator.clipboard.writeText(url).catch(() => (error = 'Cannot copy link'))}>
      Copy link
    </button>
  {:else}
    <label>
      Password <input
        type="password"
        placeholder="Optional"
        autocomplete="new-password"
        maxlength="256"
        bind:value={password}
      />
    </label>
    <label>Expires <input type="datetime-local" bind:value={expires} /></label>
    <label>Show annotations <input type="checkbox" bind:checked={annotations} /></label>
    <label>Allow download <input type="checkbox" bind:checked={download} /></label>
    <label>Allow comments <input type="checkbox" bind:checked={comments} /></label>
    <button onclick={create} disabled={busy}>
      {password ? 'Create protected link' : 'Create public link'}
    </button>
  {/if}
  {#if error}<p role="alert">{error}</p>{/if}
</dialog>
