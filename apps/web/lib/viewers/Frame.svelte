<!--
  What every open file has around it: its name, the viewer's own tools and panels, and a menu for everything else.
  In focus mode the document fills the window. The header comes back over it when the pointer is at the top, when it has
  keyboard focus, or after a tap on touch screens.
-->
<script lang="ts">
  import Download from '@lucide/svelte/icons/download'
  import Ellipsis from '@lucide/svelte/icons/ellipsis'
  import Minimize from '@lucide/svelte/icons/minimize'
  import type { Snippet } from 'svelte'
  import { contentUrl, type Item } from '../api'
  import IconButton from '../ui/IconButton.svelte'
  import Menu, { type Action } from '../ui/Menu.svelte'
  import { Controls, type Panel } from './controls.svelte'
  import Header from './Header.svelte'

  let {
    file,
    controls = new Controls(),
    tools,
    views = [],
    actions = [],
    panel,
    children,
  }: {
    file: Item
    controls?: Controls
    /** Buttons for what's used all the time. */
    tools?: Snippet
    /** Menu items for other ways to look at the file, like search or focus. */
    views?: Action[]
    /** Menu items for what can be done with it. */
    actions?: Action[]
    /** Draws the open panel. */
    panel?: Snippet<[Panel]>
    children?: Snippet
  } = $props()

  let article: HTMLElement
  let top: HTMLElement

  const download = $derived({ label: 'Download', icon: Download, link: { href: contentUrl(file.id), download: file.name } })
  // Notes have nothing to download yet.
  const menu = $derived([views, file.kind === 'file' ? [...actions, download] : actions].filter((group) => group.length))

  $effect(() => {
    // The button that was just clicked would keep the header in view.
    if (controls.focused && top.contains(document.activeElement)) (document.activeElement as HTMLElement).blur()
  })

  /** Choosing a panel in the menu opens that before the menu closes. */
  function setMenu(open: boolean) {
    if (open) controls.open = 'more'
    else if (controls.open === 'more') controls.open = null
  }

  /** A panel that was just opened keeps the focus, and in focus mode the button would bring the header back. */
  function onCloseAutoFocus(e: Event) {
    if (controls.open || controls.focused) e.preventDefault()
  }

  /** A click beside the file closes its panel. The menu closes by itself. */
  function onpointerdown(e: PointerEvent) {
    if (controls.open !== 'more' && !article.contains(e.target as Node)) controls.open = null
  }

  function onpointerenter(e: PointerEvent) {
    if (e.pointerType !== 'touch') controls.atTop = true
  }
</script>

<svelte:window {onpointerdown} />

<article class={{ focused: controls.focused }} bind:this={article}>
  <div
    class={['top', { hidden: !controls.header }]}
    role="presentation"
    bind:this={top}
    {onpointerenter}
    onpointerleave={() => (controls.atTop = false)}
  >
    <!-- What the pointer touches to bring the header back. Pages in an iframe keep every other movement to themselves. -->
    {#if controls.focused}<div class="edge"></div>{/if}
    <div class="header">
      <Header name={file.name} focused={controls.focused}>
        {#if controls.focused}
          <IconButton icon={Minimize} label="Leave focus" onclick={controls.toggleFocus} />
        {/if}
        {@render tools?.()}
        {#if menu.length}
          <Menu
            label="More"
            icon={Ellipsis}
            groups={menu}
            bind:open={() => controls.open === 'more', setMenu}
            {onCloseAutoFocus}
          />
        {/if}
      </Header>
    </div>
  </div>
  {@render children?.()}
  {#if panel && controls.open && controls.open !== 'more'}
    <section class="panel" aria-label={controls.open}>{@render panel(controls.open)}</section>
  {/if}
</article>

<style>
  article {
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr);
    height: 100%;
    background: var(--sheet);
  }
  .focused {
    position: fixed;
    inset: 0;
    z-index: 1;
    grid-template-rows: minmax(0, 1fr);
  }
  /* Over the document instead of above it, so the text stays where it is. */
  .focused .top {
    position: absolute;
    inset: 0 0 auto;
    z-index: 2;
    pointer-events: none;
  }
  .focused .edge {
    position: absolute;
    inset: 0 0 auto;
    height: var(--s-4);
    pointer-events: auto;
  }
  .focused .header {
    position: relative;
    pointer-events: auto;
  }
  .focused .hidden:not(:has(:focus-visible)) .header {
    opacity: 0;
    pointer-events: none;
  }
  .panel {
    position: absolute;
    top: calc(var(--header-h) + var(--s-2));
    right: var(--s-2);
    z-index: 3;
    width: var(--panel-w);
    max-width: calc(100% - 2 * var(--s-2));
    max-height: calc(100% - var(--header-h) - 2 * var(--s-2));
    overflow-y: auto;
    padding: var(--s-1);
    background: var(--sheet);
    border: var(--border) solid var(--rule);
    border-radius: var(--radius);
  }
</style>
