<!-- Everything about how documents look, in groups. The last ones depend on what's open. -->
<script lang="ts">
  import BookOpen from '@lucide/svelte/icons/book-open'
  import Palette from '@lucide/svelte/icons/palette'
  import PenLine from '@lucide/svelte/icons/pen-line'
  import Pilcrow from '@lucide/svelte/icons/pilcrow'
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw'
  import Type from '@lucide/svelte/icons/type'
  import Choice from '../ui/Choice.svelte'
  import IconButton from '../ui/IconButton.svelte'
  import Menu from '../ui/Menu.svelte'
  import Slider from '../ui/Slider.svelte'
  import Tabs from '../ui/Tabs.svelte'
  import Toggle from '../ui/Toggle.svelte'
  import { fontChoices } from './fonts'
  import { settings } from './settings.svelte'
  import ThemePicker from './ThemePicker.svelte'

  let { kind = 'book' }: { kind?: 'book' | 'pdf' | 'text editor' } = $props()

  const now = $derived(settings.current)
  const font = $derived(fontChoices.find((f) => f.value === now.font) ?? fontChoices[0]!)

  const theme = { name: 'Theme', icon: Palette }
  const text = { name: 'Text', icon: Type }
  const paragraphs = { name: 'Paragraphs', icon: Pilcrow }
  const page = { name: 'Page', icon: BookOpen }
  const writing = { name: 'Writing', icon: PenLine }
  const tabs = $derived({ book: [theme, text, paragraphs, page], pdf: [theme, page], 'text editor': [theme, text, writing] }[kind])

  const layouts = [
    { value: 'pages', label: 'Pages' },
    { value: 'scroll', label: 'Scroll' },
  ] as const

  const percent = (value: number) => `${Math.round(value * 100)}%`
  const lines = (value: number) => (value ? `${value} ${value === 1 ? 'line' : 'lines'}` : 'Off')
</script>

{#snippet size()}
  <Slider label="Line length" value={now.width} min={320} max={1400} step={20} onchange={(width) => settings.set({ width })} />
  <Slider label="Margin" value={now.margin} min={0} max={160} step={4} onchange={(margin) => settings.set({ margin })} />
{/snippet}

{#snippet speed()}
  <Slider
    label="Scroll speed"
    value={now.scroll_speed}
    min={5}
    max={200}
    step={5}
    onchange={(scroll_speed) => settings.set({ scroll_speed })}
  />
{/snippet}

{#snippet ruler()}
  <Slider label="Reading ruler" value={now.ruler} min={0} max={8} step={1} format={lines} onchange={(ruler) => settings.set({ ruler })} />
{/snippet}

<Tabs {tabs}>
  {#snippet actions()}
    <IconButton icon={RotateCcw} label="Reset" onclick={() => settings.reset()} />
  {/snippet}

  {#snippet children(group)}
    {#if group === 'Theme'}
      <ThemePicker />
    {:else if group === 'Text'}
      <div class="row">
        Font
        <Menu label={font.label} choices={fontChoices} chosen={font.value} onchoose={(font) => settings.set({ font })} />
      </div>
      <Slider label="Size" value={now.size} min={12} max={48} step={1} onchange={(size) => settings.set({ size })} />
      <Slider label="Weight" value={now.weight} min={300} max={800} step={50} onchange={(weight) => settings.set({ weight })} />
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
        label="Letter spacing"
        value={now.letter_spacing}
        min={-0.05}
        max={0.2}
        step={0.01}
        format={percent}
        onchange={(letter_spacing) => settings.set({ letter_spacing })}
      />
    {:else if group === 'Paragraphs'}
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
        label="Align"
        options={[
          { value: 'original', label: 'Original' },
          { value: 'left', label: 'Left' },
          { value: 'justify', label: 'Justify' },
        ]}
        value={now.align}
        onchange={(align) => settings.set({ align })}
      />
      <Toggle label="Hyphens" checked={now.hyphens} onchange={(hyphens) => settings.set({ hyphens })} />
    {:else if group === 'Writing'}
      {@render size()}
      <Toggle label="Live formatting" checked={now.live_format} onchange={(live_format) => settings.set({ live_format })} />
      <Toggle label="Fade other paragraphs" checked={now.dim} onchange={(dim) => settings.set({ dim })} />
      <Toggle label="Typewriter scrolling" checked={now.typewriter} onchange={(typewriter) => settings.set({ typewriter })} />
      <Toggle label="Line numbers" checked={now.line_numbers} onchange={(line_numbers) => settings.set({ line_numbers })} />
      <Toggle label="Spell check" checked={now.spellcheck} onchange={(spellcheck) => settings.set({ spellcheck })} />
    {:else if kind === 'pdf'}
      <Choice label="Layout" options={layouts} value={now.pdf_layout} onchange={(pdf_layout) => settings.set({ pdf_layout })} />
      <Toggle label="Two pages" checked={now.two_pages} onchange={(two_pages) => settings.set({ two_pages })} />
      {#if now.pdf_layout === 'scroll'}{@render speed()}{/if}
      {@render ruler()}
    {:else}
      <Choice label="Layout" options={layouts} value={now.layout} onchange={(layout) => settings.set({ layout })} />
      {#if now.layout === 'pages'}
        <Choice
          label="Columns"
          options={[1, 2, 3].map((n) => ({ value: n, label: String(n) }))}
          value={now.columns}
          onchange={(columns) => settings.set({ columns })}
        />
        <Toggle label="Slide pages" checked={now.animated} onchange={(animated) => settings.set({ animated })} />
      {:else}
        {@render speed()}
      {/if}
      {@render size()}
      {@render ruler()}
    {/if}
  {/snippet}
</Tabs>

<style>
  .row {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
</style>
