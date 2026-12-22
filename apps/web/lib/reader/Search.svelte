<!-- Finds text in the whole book. Matches appear as they're found. -->
<script lang="ts">
  import type { View } from 'foliate-js/view.js'
  import { settings } from './settings.svelte'

  let { view }: { view: View } = $props()

  type Match = { cfi: string; excerpt: { pre: string; match: string; post: string } }
  const MOST = 500

  let results = $state.raw<{ label: string; subitems: Match[] }[]>([])
  let searching = $state(false)
  let searched = $state('')
  let latest = 0

  $effect(() => () => {
    latest = 0
    view.clearSearch()
  })

  async function search(query: string) {
    const mine = ++latest
    results = []
    searched = query
    if (!query) return view.clearSearch()

    searching = true
    let count = 0
    for await (const result of view.search({ query, drawOptions: { color: settings.theme.link } })) {
      if (mine !== latest) return // A newer search has started, or the panel was closed.
      if (result === 'done' || count > MOST) break
      if (!('subitems' in result)) continue
      results = [...results, result]
      count += result.subitems.length
    }
    searching = false
  }

  function onsubmit(e: SubmitEvent) {
    e.preventDefault()
    search(String(new FormData(e.currentTarget as HTMLFormElement).get('query')).trim())
  }

  const focus = (input: HTMLElement) => input.focus()
</script>

<form role="search" {onsubmit}>
  <input class="field" name="query" type="search" aria-label="Search" autocomplete="off" {@attach focus} />
</form>

{#each results as chapter}
  <section>
    {#if chapter.label}<h3>{chapter.label}</h3>{/if}
    {#each chapter.subitems as { cfi, excerpt } (cfi)}
      <button class="btn" onclick={() => view.goTo(cfi)}>
        <span>{excerpt.pre}<mark>{excerpt.match}</mark>{excerpt.post}</span>
      </button>
    {/each}
  </section>
{:else}
  {#if searched}<p class="meta" role="status">{searching ? 'Searching' : 'No matches'}</p>{/if}
{/each}

<style>
  form {
    padding: var(--s-1);
  }
  h3 {
    padding: var(--s-4) var(--s-3) var(--s-2);
  }
  button {
    width: 100%;
    padding: var(--s-2) var(--s-3);
    text-align: left;
    line-height: var(--leading-body);
  }
  span {
    overflow-wrap: anywhere;
  }
  mark {
    background: var(--highlight);
    color: inherit;
  }
  p {
    padding: var(--s-4) var(--s-3);
  }
</style>
