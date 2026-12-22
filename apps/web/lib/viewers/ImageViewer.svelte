<!-- An image that starts with all of it in view. Zoom with the buttons, a pinch, or Ctrl or ⌘ and the wheel. -->
<script lang="ts">
  import { tick } from 'svelte'
  import Message from '../Message.svelte'
  import Zoom, { clampZoom } from '../ui/Zoom.svelte'

  let { src, name }: { src: string; name: string } = $props()

  let canvas = $state() as HTMLElement
  let fullWidth = $state(0) // The image's real width, once it has loaded.
  let zoom = $state(1)
  let failed = $state(false)

  /** Shrinks a large image to fit. A small one keeps its real size. */
  function onload(e: Event) {
    const { naturalWidth, naturalHeight } = e.currentTarget as HTMLImageElement
    zoom = Math.min(1, canvas.clientWidth / naturalWidth, canvas.clientHeight / naturalHeight)
    fullWidth = naturalWidth || canvas.clientWidth // Some SVGs don't have a size of their own.
  }

  /** Zooms while keeping the middle of the view where it is. */
  async function zoomTo(next: number) {
    const x = (canvas.scrollLeft + canvas.clientWidth / 2) / canvas.scrollWidth
    const y = (canvas.scrollTop + canvas.clientHeight / 2) / canvas.scrollHeight
    zoom = next
    await tick()
    canvas.scrollLeft = x * canvas.scrollWidth - canvas.clientWidth / 2
    canvas.scrollTop = y * canvas.scrollHeight - canvas.clientHeight / 2
  }

  /** Browsers report a trackpad pinch as the wheel with Ctrl held. */
  function onwheel(e: WheelEvent) {
    if (!e.ctrlKey && !e.metaKey) return
    e.preventDefault()
    zoomTo(clampZoom(zoom * Math.exp(-e.deltaY / 200)))
  }
</script>

{#if failed}
  <Message text="Can't show this image" />
{:else}
  <div class="viewer">
    <Zoom {zoom} onzoom={zoomTo} />
    <div class="canvas" bind:this={canvas} {onwheel}>
      <img {src} alt={name} hidden={!fullWidth} style:width="{fullWidth * zoom}px" {onload} onerror={() => (failed = true)} />
    </div>
  </div>
{/if}

<style>
  .viewer {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    gap: var(--s-2);
    min-width: 0;
  }
  .canvas {
    display: flex;
    overflow: auto;
    background: var(--canvas);
  }
  img {
    flex: none;
    margin: auto; /* Centers it, and unlike centering with flex, still lets you scroll to every edge. */
  }
  img[hidden] {
    display: none;
  }
</style>
