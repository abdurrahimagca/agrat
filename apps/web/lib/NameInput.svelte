<!-- Asks for the name of something new. Enter or clicking away saves it, and Escape cancels. -->
<script lang="ts">
  let {
    label,
    onsave,
    onclose,
  }: {
    label: string
    onsave: (name: string) => Promise<void>
    onclose: () => void
  } = $props()

  let name = $state('')
  let failed = $state(false)
  // Removing the input also blurs it, which would save a second time without this.
  let done = false

  async function save() {
    if (done) return
    done = true
    try {
      if (name.trim()) await onsave(name.trim())
      onclose()
    } catch {
      // Stay open, so the name isn't lost.
      failed = true
      done = false
    }
  }

  function cancel() {
    done = true
    onclose()
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === 'Enter') save()
    if (e.key === 'Escape') cancel()
  }
</script>

<input
  class="field"
  aria-label={label}
  bind:value={name}
  {onkeydown}
  onblur={save}
  {@attach (input) => input.focus()}
/>
{#if failed}
  <p role="alert">Couldn't save. Press Enter to try again</p>
{/if}
