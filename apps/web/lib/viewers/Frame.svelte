<!--
  What every open file has around it: its name, the viewer's own tools and a download link.
  In focus mode only the document is left, on the whole screen. The viewer decides when the controls come back.
-->
<script lang="ts">
  import type { Snippet } from 'svelte'
  import { contentUrl, type Item } from '../api'

  let {
    file,
    tools,
    children,
    focused = $bindable(false),
    controls = true,
  }: {
    file: Item
    tools?: Snippet
    children?: Snippet
    focused?: boolean
    /** Whether the controls show in focus mode. */
    controls?: boolean
  } = $props()

  $effect(() => {
    if (!focused) return
    // Without this, or where it isn't allowed, focus mode still fills the window.
    document.documentElement.requestFullscreen?.().catch(() => {})
    return () => {
      if (document.fullscreenElement) document.exitFullscreen()
    }
  })

  /** Escape leaves full screen without telling the page why. */
  function onfullscreenchange() {
    if (!document.fullscreenElement) focused = false
  }
</script>

<svelte:document {onfullscreenchange} />

<article class={{ focused }}>
  {#if !focused || controls}
    <header>
      <h2>{file.name}</h2>
      {@render tools?.()}
      <a class="btn outline" href={contentUrl(file.id)} download={file.name}>Download</a>
    </header>
  {/if}
  {@render children?.()}
</article>

<style>
  article {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr);
    gap: var(--s-4);
    height: 100%;
  }
  header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-1);
  }
  h2 {
    flex: 1 1 var(--comment-w);
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .focused {
    position: fixed;
    inset: 0;
    grid-template-rows: minmax(0, 1fr);
    background: var(--sheet);
  }
  /* Over the document instead of above it, so the text stays where it is. */
  .focused header {
    position: absolute;
    inset: 0 0 auto;
    z-index: 1;
    padding: var(--s-3) var(--s-5);
    background: var(--sheet);
    border-bottom: var(--border) solid var(--rule);
  }
</style>
