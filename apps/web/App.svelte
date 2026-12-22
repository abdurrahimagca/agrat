<!-- Finds out who is signed in, then shows their library. -->
<script lang="ts">
  import { api, ApiError, call } from './lib/api'
  import Library from './lib/Library.svelte'
  import Message from './lib/Message.svelte'

  let me = $state(call(api.me.$get()))

  const isSignedOut = (error: unknown) => error instanceof ApiError && error.status === 401
</script>

{#await me then { spaces }}
  <Library initialSpaces={spaces} />
{:catch error}
  {#if isSignedOut(error)}
    <Message text="Signed out" />
  {:else}
    <Message text="Can't reach the server" onretry={() => (me = call(api.me.$get()))} />
  {/if}
{/await}
