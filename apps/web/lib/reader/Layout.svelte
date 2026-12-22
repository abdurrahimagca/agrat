<!-- A document on the background of its theme, with a floating bar that shows when the pointer nears the bottom. -->
<script lang="ts">
  import type { Snippet } from 'svelte'
  import { contentUrl } from '../api'
  import type { Controls } from '../viewers/controls.svelte'
  import FloatingBar from '../viewers/FloatingBar.svelte'
  import { settings } from './settings.svelte'
  import { isDark } from './themes'

  let {
    area = $bindable(),
    controls,
    children,
    bar,
  }: {
    /** The element the document goes in. */
    area?: HTMLElement
    controls: Controls
    children?: Snippet
    bar?: Snippet
  } = $props()

  const theme = $derived(settings.theme)
</script>

<div class="layout" role="presentation" onpointerleave={() => (controls.atBottom = false)}>
  <div
    class="area"
    bind:this={area}
    style:background-color={theme.background}
    style:background-image={theme.image_id && `url(${contentUrl(theme.image_id)})`}
    style:color={theme.text}
    style:color-scheme={isDark(theme) ? 'dark' : 'light'}
    style:--dim="color-mix(in srgb, {theme.background} 75%, transparent)"
  >
    {@render children?.()}
  </div>
  {#if bar}
    <FloatingBar {controls}>{@render bar()}</FloatingBar>
  {/if}
</div>

<style>
  .layout {
    position: relative;
    min-height: 0;
  }
  .area {
    position: relative;
    height: 100%;
    overflow: hidden;
    background-size: cover;
    background-position: center;
  }
</style>
