<!-- Starts and stops the scrolling. -->
<script lang="ts">
  import Pause from '@lucide/svelte/icons/pause'
  import Play from '@lucide/svelte/icons/play'
  import IconButton from '../ui/IconButton.svelte'

  let { playing = $bindable() }: { playing: boolean } = $props()
</script>

<IconButton
  icon={playing ? Pause : Play}
  label={playing ? 'Pause scrolling' : 'Scroll automatically'}
  onclick={() => (playing = !playing)}
/>
