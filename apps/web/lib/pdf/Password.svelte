<!-- Asks for the password of a locked PDF. -->
<script lang="ts">
  let { wrong, onsubmit }: { wrong: boolean; onsubmit: (password: string) => void } = $props()

  let password = $state('')

  function submit(e: SubmitEvent) {
    e.preventDefault()
    onsubmit(password)
  }
</script>

<form onsubmit={submit}>
  <label for="pdf-password">Password</label>
  <input class="field" id="pdf-password" type="password" autocomplete="off" bind:value={password} />
  {#if wrong}<p role="alert">Wrong password</p>{/if}
  <button class="btn outline">Open</button>
</form>

<style>
  form {
    position: absolute;
    inset: 0;
    margin: auto;
    width: var(--comment-w);
    height: fit-content;
    display: grid;
    justify-items: start;
    gap: var(--s-2);
  }
</style>
