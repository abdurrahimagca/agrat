<!-- Finds and replaces text in the editor. CodeMirror does the searching and marks the matches. -->
<script lang="ts">
  import ArrowDown from '@lucide/svelte/icons/arrow-down'
  import ArrowUp from '@lucide/svelte/icons/arrow-up'
  import Replace from '@lucide/svelte/icons/replace'
  import ReplaceAll from '@lucide/svelte/icons/replace-all'
  import X from '@lucide/svelte/icons/x'
  import {
    closeSearchPanel,
    findNext,
    findPrevious,
    getSearchQuery,
    replaceAll,
    replaceNext,
    SearchQuery,
    setSearchQuery,
  } from '@codemirror/search'
  import type { EditorView } from '@codemirror/view'
  import IconButton from '../ui/IconButton.svelte'

  let { view }: { view: EditorView } = $props()

  // svelte-ignore state_referenced_locally
  let { search, replace } = $state(getSearchQuery(view.state))

  function update() {
    view.dispatch({ effects: setSearchQuery.of(new SearchQuery({ search, replace, literal: true })) })
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') closeSearchPanel(view)
    else if (e.key === 'Enter' && e.shiftKey) findPrevious(view)
    else if (e.key === 'Enter') findNext(view)
    else return
    e.preventDefault()
  }

  /** CodeMirror goes to the field with this attribute when the panel is already open. */
  const mainField = { 'main-field': 'true' }
</script>

<div role="search">
  <input class="field" aria-label="Find" bind:value={search} oninput={update} {onkeydown} {...mainField} />
  <IconButton icon={ArrowUp} label="Previous" onclick={() => findPrevious(view)} />
  <IconButton icon={ArrowDown} label="Next" onclick={() => findNext(view)} />
  <input class="field" aria-label="Replace with" placeholder="Replace" bind:value={replace} oninput={update} {onkeydown} />
  <IconButton icon={Replace} label="Replace" onclick={() => replaceNext(view)} />
  <IconButton icon={ReplaceAll} label="Replace all" onclick={() => replaceAll(view)} />
  <IconButton icon={X} label="Close" onclick={() => closeSearchPanel(view)} />
</div>

<style>
  div {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-1);
    padding: var(--s-2);
    font: var(--weight-regular) var(--text-body) / var(--leading-body) var(--font);
    letter-spacing: normal;
    background: var(--panel);
    color: var(--ink);
  }
  .field {
    flex: 1 1 0;
    min-width: calc(3 * var(--control-h));
  }
</style>
