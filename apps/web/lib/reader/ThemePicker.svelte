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

{#snippet swatch(id: string, name: string, { background, text }: Theme, sample = 'Aa')}
  <button
    aria-label={name}
    title={name}
    aria-pressed={now.theme === id}
    style:background-color={background}
    style:color={text}
    onclick={() => settings.set({ theme: id })}
  >
    {sample}
  </button>
{/snippet}

<div role="group" aria-label="Theme">
  {@render swatch('auto', 'Auto', settings.autoTheme, 'Auto')}
  {#each [...BUILT_IN, ...now.themes] as theme (theme.id)}
    {@render swatch(theme.id, theme.name, theme)}
  {/each}
  <button class="new" aria-label="New theme" title="New theme" onclick={createTheme}><Plus /></button>
</div>

{#if custom}
  <ThemeEditor theme={custom} onchange={changeTheme} ondelete={() => deleteTheme(custom)} />
{/if}

<style>
  div {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: var(--s-2);
  }
  button {
    display: grid;
    place-items: center;
    min-height: var(--control-h-large);
    border: var(--border) solid var(--edge);
    border-radius: var(--radius);
    background: none;
    cursor: pointer;
  }
  .new:hover {
    background: var(--hover);
  }
  [aria-pressed='true'] {
    outline: var(--focus-w) solid var(--ink);
    outline-offset: var(--focus-w);
  }
</style>
