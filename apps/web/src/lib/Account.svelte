<script lang="ts">
  import './account.css'
  import Tokens from './Tokens.svelte'
  import { request, type User } from './api'
  let { user }: { user: User } = $props()
  let dialog: HTMLDialogElement
  let screen = $state('Account')
  let theme = $state(localStorage.getItem('agrat.theme') ?? 'auto')
  let shares = $state<{ id: string; mode: string; slug: string; name: string; expires_at: number | null }[]>(
    [],
  )
  let error = $state('')
  $effect(() => {
    localStorage.setItem('agrat.theme', theme)
    if (theme === 'auto') delete document.documentElement.dataset.theme
    else document.documentElement.dataset.theme = theme
  })
  async function list() {
    screen = 'Shares'
    shares = []
    try {
      shares = (await request<{ shares: typeof shares }>('/shares')).shares
    } catch {
      error = 'Cannot load shares'
    }
  }
  async function revoke(id: string) {
    try {
      await request('/shares/' + id, { method: 'DELETE' })
      shares = shares.filter((s) => s.id !== id)
    } catch {
      error = 'Cannot revoke link'
    }
  }
</script>

<button
  class="action"
  onclick={() => {
    screen = 'Account'
    error = ''
    dialog.showModal()
  }}
>
  Account
</button>
<dialog bind:this={dialog} class="account" aria-labelledby="screen" onclose={() => (screen = 'Account')}>
  <header>
    <h2 id="screen">{screen}</h2>
    <button onclick={() => dialog.close()}>Close</button>
  </header>
  {#if screen === 'Account'}
    <button onclick={list}>Shares</button>
    <button onclick={() => (screen = 'Settings')}>Settings</button>
  {:else if screen === 'Shares'}
    {#each shares as s (s.id)}
      <article>
        <a href={'/share/' + s.slug} target="_blank" rel="noreferrer">{s.name}</a>
        <span>{s.mode}{s.expires_at ? ' · ' + new Date(s.expires_at).toLocaleString() : ''}</span>
        <button onclick={() => revoke(s.id)}>Revoke</button>
      </article>
    {/each}
  {:else}
    <p>{user.name} {user.email}</p>
    <label>
      Theme <select bind:value={theme}>
        <option value="auto">System</option>
        <option value="light">Light</option><option value="dark">Dark</option>
      </select>
    </label>
    <Tokens />
  {/if}
  {#if error}<p role="alert">{error}</p>{/if}
</dialog>
