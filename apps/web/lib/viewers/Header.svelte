<!-- The line above everything beside the sidebar. While the sidebar is collapsed, this has the logo and the way back. -->
<script lang="ts">
  import ArrowLeft from '@lucide/svelte/icons/arrow-left'
  import PanelLeftOpen from '@lucide/svelte/icons/panel-left-open'
  import type { Snippet } from 'svelte'
  import { titleOf } from '../formats'
  import { getClose } from '../library'
  import { sidebar } from '../sidebar.svelte'
  import HomeButton from '../HomeButton.svelte'
  import IconButton from '../ui/IconButton.svelte'

  let {
    name,
    focused = false,
    children,
  }: {
    /** The name of the open file. */
    name?: string
    focused?: boolean
    /** Buttons at the end. */
    children?: Snippet
  } = $props()

  const close = getClose()
</script>

<header>
  {#if sidebar.collapsed && !focused}
    <span class="collapsed">
      <HomeButton small />
      <IconButton icon={PanelLeftOpen} label="Show sidebar" onclick={sidebar.toggle} />
    </span>
  {/if}
  {#if name && !focused}
    <span class="back"><IconButton icon={ArrowLeft} label="Back" onclick={close} /></span>
  {/if}
  <h1 class="cut" title={name}>{titleOf(name ?? '')}</h1>
  {@render children?.()}
</header>

<style>
  header {
    display: flex;
    align-items: center;
    height: var(--header-h);
    padding: 0 var(--s-2);
    background: var(--sheet);
    border-bottom: var(--border) solid var(--rule);
  }
  h1 {
    flex: 1;
    padding-left: var(--s-2);
    font: var(--weight-medium) var(--text-body) / var(--leading-snug) var(--font);
  }
  .collapsed {
    display: flex;
    align-items: center;
  }
  .back {
    display: none;
  }
  /* Small screens have no sidebar beside the file, only the way back to it. */
  @media (max-width: 800px) {
    .collapsed {
      display: none;
    }
    .back {
      display: block;
    }
  }
</style>
