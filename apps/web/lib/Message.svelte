<!-- A message in the middle of its container, with an optional Retry button. -->
<script lang="ts">
  let { text, onretry }: { text: string; onretry?: () => void } = $props()
</script>

<div class="message" role="status">
  <h2>{text}</h2>
  {#if onretry}
    <button class="btn outline" onclick={onretry}>Retry</button>
  {/if}
</div>

<style>
  .message {
    height: 100%;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: var(--s-5);
  }
</style>
