<!-- A document on the background of its theme, with room for a panel beside it and a footer below. -->
<script lang="ts">
  import type { Snippet } from 'svelte'
  import { contentUrl } from '../api'
  import { settings } from './settings.svelte'
  import { isDark } from './themes'

  let {
    area = $bindable(),
    focused,
    controls,
    children,
    panel,
    footer,
  }: {
    /** The element the document goes in. */
    area?: HTMLElement
    focused: boolean
    /** Whether the panel and the footer show in focus mode. */
    controls: boolean
    children?: Snippet
    panel?: Snippet
    footer?: Snippet
  } = $props()

  const theme = $derived(settings.theme)
</script>

<div class={['layout', { focused }]}>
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
  {#if panel}
    <aside>{@render panel()}</aside>
  {/if}
  {#if footer && (!focused || controls)}
    <footer>{@render footer()}</footer>
  {/if}
</div>

<style>
  .layout {
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    grid-template-rows: minmax(0, 1fr) auto;
    min-height: 0;
  }
  .area {
    position: relative;
    overflow: hidden;
    background-size: cover;
    background-position: center;
  }
  aside {
    width: var(--sidebar-w);
    padding: var(--s-4);
    overflow-y: auto;
    background: var(--panel);
  }
  footer {
    grid-column: 1 / -1;
    min-height: var(--control-h);
  }
  /* Over the text, so it doesn't move when the controls come and go. */
  .focused footer {
    position: absolute;
    inset: auto 0 0;
    padding: var(--s-2) var(--s-5);
    background: var(--sheet);
    border-top: var(--border) solid var(--rule);
  }
  .focused aside {
    padding-block: calc(var(--s-9) + var(--s-4)); /* Clear of the controls. */
  }
  @media (max-width: 800px) {
    aside {
      position: absolute;
      inset: 0 0 0 auto;
      max-width: 100%;
    }
  }
</style>
