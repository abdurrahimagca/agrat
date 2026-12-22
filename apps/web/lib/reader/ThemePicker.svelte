<!-- The themes to choose from, and the editor for your own. -->
<script lang="ts">
  import Plus from '@lucide/svelte/icons/plus'
  import type { Theme } from '../api'
  import { settings } from './settings.svelte'
  import ThemeEditor from './ThemeEditor.svelte'
  import { BUILT_IN } from './themes'

  const now = $derived(settings.current)
  const custom = $derived(now.themes.find((t) => t.id === now.theme))

  /** Starts a new theme from the one in use. */
  function createTheme() {
    const theme = { ...settings.theme, id: crypto.randomUUID(), name: `My theme ${now.themes.length + 1}` }
    settings.set({ theme: theme.id, themes: [...now.themes, theme] })
  }

  const changeTheme = (theme: Theme) =>
    settings.set({ themes: now.themes.map((other) => (other.id === theme.id ? theme : other)) })

  const deleteTheme = (theme: Theme) =>
    settings.set({ theme: 'auto', themes: now.themes.filter((other) => other.id !== theme.id) })
</script>

<div>
  <button aria-pressed={now.theme === 'auto'} onclick={() => settings.set({ theme: 'auto' })}>Auto</button>
  {#each [...BUILT_IN, ...now.themes] as theme (theme.id)}
    <button
      aria-pressed={now.theme === theme.id}
      style:background-color={theme.background}
      style:color={theme.text}
      onclick={() => settings.set({ theme: theme.id })}
    >
      {theme.name}
    </button>
  {/each}
  <button aria-label="New theme" onclick={createTheme}><Plus /></button>
</div>

{#if custom}
  <ThemeEditor theme={custom} onchange={changeTheme} ondelete={() => deleteTheme(custom)} />
{/if}

<style>
  div {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: var(--s-2);
  }
  button {
    display: grid;
    align-items: center;
    min-height: var(--s-8);
    padding: 0 var(--s-2);
    border: var(--border) solid var(--rule);
    border-radius: var(--radius);
    background: var(--sheet);
    cursor: pointer;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  button > :global(svg) {
    margin: auto;
  }
  [aria-pressed='true'] {
    outline: var(--focus-w) solid var(--ink);
    outline-offset: var(--border);
  }
</style>
