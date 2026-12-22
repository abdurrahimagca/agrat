<!-- Zoom out, the current zoom, zoom in. Clicking the current zoom goes back to 100%. -->
<script module lang="ts">
  const MIN = 0.1
  const MAX = 8
  const STEP = 1.25

  export const clampZoom = (zoom: number) => Math.min(MAX, Math.max(MIN, zoom))
</script>

<script lang="ts">
  import Minus from '@lucide/svelte/icons/minus'
  import Plus from '@lucide/svelte/icons/plus'
  import IconButton from './IconButton.svelte'

  let { zoom, onzoom }: { zoom: number; onzoom: (zoom: number) => void } = $props()
</script>

<div role="group" aria-label="Zoom">
  <IconButton icon={Minus} label="Zoom out" disabled={zoom <= MIN} onclick={() => onzoom(clampZoom(zoom / STEP))} />
  <button class="btn percent" aria-label="Actual size" onclick={() => onzoom(1)}>{Math.round(zoom * 100)}%</button>
  <IconButton icon={Plus} label="Zoom in" disabled={zoom >= MAX} onclick={() => onzoom(clampZoom(zoom * STEP))} />
</div>

<style>
  div {
    display: flex;
  }
  .percent {
    font-variant-numeric: tabular-nums;
  }
</style>
