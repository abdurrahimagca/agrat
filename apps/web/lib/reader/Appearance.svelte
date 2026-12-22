<!-- Everything about how documents look while reading. -->
<script lang="ts">
  import type { Theme } from '../api'
  import Choice from '../ui/Choice.svelte'
  import Menu from '../ui/Menu.svelte'
  import Slider from '../ui/Slider.svelte'
  import Toggle from '../ui/Toggle.svelte'
  import { fontChoices } from './fonts'
  import { settings } from './settings.svelte'
  import ThemeEditor from './ThemeEditor.svelte'
  import { BUILT_IN } from './themes'

  const now = $derived(settings.current)
  const custom = $derived(now.themes.find((t) => t.id === now.theme))
  const font = $derived(fontChoices.find((f) => f.value === now.font) ?? fontChoices[0]!)

  const px = (value: number) => `${value} px`
  const percent = (value: number) => `${Math.round(value * 100)}%`
  const lines = (value: number) => (value ? `${value} ${value === 1 ? 'line' : 'lines'}` : 'Off')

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

{#snippet swatch(id: string, name: string, theme: Theme)}
  <button
    class="swatch"
    aria-pressed={now.theme === id}
    style:background-color={theme.background}
    style:color={theme.text}
    onclick={() => settings.set({ theme: id })}
  >
    {name}
  </button>
{/snippet}

<section>
  <h3>Theme</h3>
  <div class="swatches">
    <button class="swatch auto" aria-pressed={now.theme === 'auto'} onclick={() => settings.set({ theme: 'auto' })}>
      Auto
    </button>
    {#each [...BUILT_IN, ...now.themes] as theme (theme.id)}
      {@render swatch(theme.id, theme.name, theme)}
    {/each}
  </div>
  {#if custom}
    <ThemeEditor theme={custom} onchange={changeTheme} ondelete={() => deleteTheme(custom)} />
  {/if}
  <button class="btn outline" onclick={createTheme}>New theme</button>
</section>

<section>
  <h3>Text</h3>
  <Menu label={font.label} choices={fontChoices} chosen={font.value} onchoose={(font) => settings.set({ font })} />
  <Slider label="Size" value={now.size} min={12} max={48} step={1} format={px} onchange={(size) => settings.set({ size })} />
  <Slider label="Weight" value={now.weight} min={300} max={800} step={50} onchange={(weight) => settings.set({ weight })} />
  <Slider
    label="Letter spacing"
    value={now.letter_spacing}
    min={-0.05}
    max={0.2}
    step={0.01}
    format={percent}
    onchange={(letter_spacing) => settings.set({ letter_spacing })}
  />
</section>

<section>
  <h3>Paragraphs</h3>
  <Slider
    label="Line height"
    value={now.line_height}
    min={1}
    max={2.6}
    step={0.05}
    format={percent}
    onchange={(line_height) => settings.set({ line_height })}
  />
  <Slider
    label="Space between"
    value={now.paragraph_gap}
    min={0}
    max={2.5}
    step={0.1}
    format={percent}
    onchange={(paragraph_gap) => settings.set({ paragraph_gap })}
  />
  <Slider
    label="First line indent"
    value={now.indent}
    min={0}
    max={4}
    step={0.25}
    format={percent}
    onchange={(indent) => settings.set({ indent })}
  />
  <Choice
    label="Alignment"
    options={[
      { value: 'original', label: 'Original' },
      { value: 'left', label: 'Left' },
      { value: 'justify', label: 'Justified' },
    ]}
    value={now.align}
    onchange={(align) => settings.set({ align })}
  />
  <Toggle label="Hyphens" checked={now.hyphens} onchange={(hyphens) => settings.set({ hyphens })} />
</section>

<section>
  <h3>Page</h3>
  <Choice
    label="Layout"
    options={[
      { value: 'pages', label: 'Pages' },
      { value: 'scroll', label: 'Scroll' },
    ]}
    value={now.layout}
    onchange={(layout) => settings.set({ layout })}
  />
  {#if now.layout === 'pages'}
    <Choice
      label="Columns"
      options={[1, 2, 3].map((n) => ({ value: n, label: String(n) }))}
      value={now.columns}
      onchange={(columns) => settings.set({ columns })}
    />
    <Toggle label="Slide pages" checked={now.animated} onchange={(animated) => settings.set({ animated })} />
  {:else}
    <Slider
      label="Auto-scroll speed"
      value={now.scroll_speed}
      min={5}
      max={200}
      step={5}
      onchange={(scroll_speed) => settings.set({ scroll_speed })}
    />
  {/if}
  <Slider label="Line length" value={now.width} min={320} max={1400} step={20} format={px} onchange={(width) => settings.set({ width })} />
  <Slider
    label="Top and bottom margin"
    value={now.margin}
    min={0}
    max={160}
    step={4}
    format={px}
    onchange={(margin) => settings.set({ margin })}
  />
  <Slider label="Reading ruler" value={now.ruler} min={0} max={8} step={1} format={lines} onchange={(ruler) => settings.set({ ruler })} />
</section>

<button class="btn outline" onclick={() => settings.reset()}>Reset</button>

<style>
  section {
    display: grid;
    gap: var(--s-3);
    justify-items: stretch;
    margin-bottom: var(--s-6);
  }
  section > :global(button) {
    justify-self: start;
  }
  .swatches {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: var(--s-2);
  }
  .swatch {
    min-height: var(--s-8);
    padding: 0 var(--s-2);
    border: var(--border) solid var(--rule);
    border-radius: var(--radius);
    cursor: pointer;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .swatch[aria-pressed='true'] {
    outline: var(--focus-w) solid var(--ink);
    outline-offset: var(--border);
  }
  .auto {
    background: var(--sheet);
  }
</style>
