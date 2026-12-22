<!-- An image that starts with all of it in view. Zoom with the buttons, a pinch, or Ctrl or ⌘ and the wheel. -->
<script lang="ts">
  import { tick } from 'svelte'
  import { contentUrl, type Item } from '../api'
  import Message from '../Message.svelte'
  import Zoom, { clampZoom } from '../ui/Zoom.svelte'
  import Frame from './Frame.svelte'

  let { file }: { file: Item } = $props()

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

<Frame {file}>
  {#snippet tools()}
    {#if !failed}<Zoom {zoom} onzoom={zoomTo} />{/if}
  {/snippet}
  {#if failed}
    <Message text="Can't show this image" />
  {:else}
    <div class="canvas" bind:this={canvas} {onwheel}>
      <img
        src={contentUrl(file.id)}
        alt={file.name}
        hidden={!fullWidth}
        style:width="{fullWidth * zoom}px"
        {onload}
        onerror={() => (failed = true)}
      />
    </div>
  {/if}
</Frame>

<style>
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
