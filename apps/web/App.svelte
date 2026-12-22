<!-- Finds out who is signed in, then shows their library. -->
<script lang="ts">
  import { api, ApiError, call } from './lib/api'
  import Library from './lib/Library.svelte'
  import Message from './lib/Message.svelte'
  import { settings } from './lib/reader/settings.svelte'

  let me = $state(signIn())

  async function signIn() {
    const { user, spaces } = await call(api.me.$get())
    settings.load(user.reader_settings)
    return { spaces }
  }

  const isSignedOut = (error: unknown) => error instanceof ApiError && error.status === 401
</script>

{#await me then { spaces }}
  <Library initialSpaces={spaces} />
{:catch error}
  {#if isSignedOut(error)}
    <Message text="Signed out" />
  {:else}
    <Message text="Can't reach the server" onretry={() => (me = signIn())} />
  {/if}
{/await}
