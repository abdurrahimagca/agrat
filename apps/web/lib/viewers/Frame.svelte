<!--
  What every open file has around it: its name, the viewer's own tools and a menu for everything else.
  In focus mode only the document is left, on the whole screen. The viewer decides when the controls come back.
-->
<script lang="ts">
  import ArrowLeft from '@lucide/svelte/icons/arrow-left'
  import Download from '@lucide/svelte/icons/download'
  import Ellipsis from '@lucide/svelte/icons/ellipsis'
  import type { Snippet } from 'svelte'
  import { contentUrl, type Item } from '../api'
  import { getClose } from '../library'
  import IconButton from '../ui/IconButton.svelte'
  import Menu, { type Action } from '../ui/Menu.svelte'

  let {
    file,
    tools,
    actions = [],
    children,
    focused = $bindable(false),
    controls = true,
  }: {
    file: Item
    /** Buttons for what's used all the time. */
    tools?: Snippet
    /** Menu items for the rest. */
    actions?: Action[]
    children?: Snippet
    focused?: boolean
    /** Whether the controls show in focus mode. */
    controls?: boolean
  } = $props()

  const close = getClose()
  const download = $derived({ label: 'Download', icon: Download, link: { href: contentUrl(file.id), download: file.name } })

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
      <span class="back"><IconButton icon={ArrowLeft} label="Back" onclick={close} /></span>
      <h2>{file.name}</h2>
      {@render tools?.()}
      <Menu label="More" icon={Ellipsis} actions={[...actions, download]} />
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
    align-items: center;
    gap: var(--s-1);
  }
  .back {
    display: none;
  }
  h2 {
    flex: 1;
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
  @media (max-width: 800px) {
    article:not(.focused) .back {
      display: block;
    }
    h2 {
      font: var(--weight-semibold) var(--text-lead) / var(--leading-snug) var(--font);
      letter-spacing: normal;
    }
  }
</style>
