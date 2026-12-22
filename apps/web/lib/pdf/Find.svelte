<!-- Finds text in a PDF. The pages show the matches, and Enter goes to the next one. -->
<script lang="ts">
  import ArrowDown from '@lucide/svelte/icons/arrow-down'
  import ArrowUp from '@lucide/svelte/icons/arrow-up'
  import IconButton from '../ui/IconButton.svelte'
  import type { Pdf } from './pdf.svelte'

  let { pdf }: { pdf: Pdf } = $props()

  let query = $state('')
  let searched = $state('')

  $effect(() => () => pdf.stopFinding())

  function find(direction: 'next' | 'previous') {
    const text = query.trim()
    if (!text) return pdf.stopFinding()
    pdf.find(text, direction, text !== searched)
    searched = text
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key !== 'Enter') return
    e.preventDefault()
    find(e.shiftKey ? 'previous' : 'next')
  }

  const focus = (input: HTMLElement) => input.focus()
</script>

<div role="search">
  <input class="field" type="search" aria-label="Search" autocomplete="off" bind:value={query} {onkeydown} {@attach focus} />
  <IconButton icon={ArrowUp} label="Previous" onclick={() => find('previous')} />
  <IconButton icon={ArrowDown} label="Next" onclick={() => find('next')} />
</div>
{#if searched}
  <p class="meta" role="status">
    {#if pdf.matches.total}{pdf.matches.current} / {pdf.matches.total}{:else if !pdf.searching}No matches{/if}
  </p>
  {#if pdf.scans.reading}
    <p class="meta">Reading page {pdf.scans.reading} of {pdf.pageCount}</p>
  {/if}
{/if}

<style>
  div {
    display: flex;
    gap: var(--s-1);
    padding: var(--s-1);
  }
  p {
    padding: var(--s-2) var(--s-3);
  }
</style>
