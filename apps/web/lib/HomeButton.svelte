<!-- The logo. It closes the open file. -->
<script lang="ts">
  import { getClose } from './library'
  import Logo from './ui/Logo.svelte'

  let { small = false }: { small?: boolean } = $props()

  const close = getClose()
</script>

<button class="btn" aria-label="agrat, home" title="Home" onclick={close}>
  <Logo {small} />
  {#if !small}<span>agrat</span>{/if}
</button>

<style>
  button {
    gap: var(--s-3);
    padding: var(--s-1) var(--s-2) var(--s-1) var(--s-1);
    font-size: var(--text-logo);
    font-weight: var(--weight-semibold);
    letter-spacing: var(--tracking-display);
  }
  button:has(:global(.small)) {
    padding: 0 var(--s-2);
  }
</style>
