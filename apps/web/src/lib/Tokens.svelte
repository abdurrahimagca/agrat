<script lang="ts">
  import { onMount } from 'svelte'
  import { api, call, type Token } from './api'
  let tokens = $state<Pick<Token, 'id' | 'name'>[]>([])
  let name = $state('')
  let secret = $state('')
  let error = $state('')
  let busy = $state(false)

  // The server only accepts JSON writes here, so a cross-site form post can't mint a token.
  const json = { headers: { 'content-type': 'application/json' } }

  async function run(work: () => Promise<void>) {
    busy = true
    error = secret = ''
    try {
      await work()
    } catch {
      error = 'Token request failed'
    } finally {
      busy = false
    }
  }
  const list = () =>
    run(async () => {
      tokens = (await call(api.tokens.$get())).tokens
    })
  const create = () =>
    run(async () => {
      const data = await call(api.tokens.$post({ json: { name } }))
      tokens = [{ id: data.id, name }, ...tokens]
      name = ''
      secret = data.token
    })
  const revoke = (id: string) =>
    run(async () => {
      await call(api.tokens[':id'].$delete({ param: { id } }, json))
      tokens = tokens.filter((t) => t.id !== id)
    })
  onMount(() => {
    void list()
  })
</script>

<section>
  <h3>API tokens</h3>
  <form
    onsubmit={(e) => {
      e.preventDefault()
      create()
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
      {token.name}<button disabled={busy} onclick={() => revoke(token.id)}>Revoke</button>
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
