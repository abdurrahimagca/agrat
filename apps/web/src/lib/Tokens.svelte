<script lang="ts">
  import { onMount } from 'svelte'
  let tokens = $state<{ id: string; name: string }[]>([])
  let name = $state('')
  let secret = $state('')
  let error = $state('')
  let busy = $state(false)

  async function update(method = 'GET', path = '') {
    busy = true
    error = secret = ''
    try {
      const response = await fetch('/api/tokens' + path, {
        method,
        headers: { 'content-type': 'application/json' },
        body: method === 'POST' ? JSON.stringify({ name }) : undefined,
      })
      if (!response.ok) throw Error()
      const data = await response.json()
      if (method === 'GET') tokens = data.tokens
      if (method === 'POST') {
        tokens = [{ id: data.id, name }, ...tokens]
        name = ''
        secret = data.token
      }
      if (method === 'DELETE') tokens = tokens.filter((t) => '/' + t.id !== path)
    } catch {
      error = 'Token request failed'
    } finally {
      busy = false
    }
  }
  onMount(() => {
    void update()
  })
</script>

<section>
  <h3>API tokens</h3>
  <form
    onsubmit={(e) => {
      e.preventDefault()
      update('POST')
    }}
  >
    <input
      aria-label="Token name"
      placeholder="Name"
      required
      maxlength="100"
      bind:value={name}
      disabled={busy}
    />
    <button disabled={!name.trim() || busy}>Create</button>
  </form>
  {#if secret}
    <label>Copy now <input readonly value={secret} onclick={(e) => e.currentTarget.select()} /></label>
    <button onclick={() => (secret = '')}>Done</button>
  {/if}
  {#each tokens as token (token.id)}
    <div>
      {token.name}<button disabled={busy} onclick={() => update('DELETE', '/' + token.id)}>Revoke</button>
    </div>
  {/each}
  {#if error}<p role="alert">{error}</p>{/if}
</section>

<style>
  section {
    display: grid;
    gap: var(--s-3);
    margin-block: var(--s-5);
    max-width: var(--measure);
  }
  div,
  form {
    display: flex;
    gap: var(--s-3);
    justify-content: space-between;
    align-items: center;
    overflow-wrap: anywhere;
  }
  button,
  input {
    background: var(--panel);
    border: none;
    border-radius: var(--radius);
    min-height: var(--control-h);
    padding-inline: var(--s-3);
    min-width: 0;
  }
  input {
    flex: 1;
  }
  button {
    cursor: pointer;
  }
  button:hover {
    background: var(--ink);
    color: var(--on-ink);
  }
</style>
