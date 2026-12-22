<!-- Everything about how documents look. A PDF has its own pages, so most of it is only for books. -->
<script lang="ts">
  import type { Pdf } from '../pdf/pdf.svelte'
  import Choice from '../ui/Choice.svelte'
  import Group from '../ui/Group.svelte'
  import Select from '../ui/Select.svelte'
  import Slider from '../ui/Slider.svelte'
  import Tiles from '../ui/Tiles.svelte'
  import Toggle from '../ui/Toggle.svelte'
  import { fontChoices } from './fonts'
  import { settings } from './settings.svelte'
  import ThemePicker from './ThemePicker.svelte'

  let { pdf }: { /** The open file, if it's a PDF. */ pdf?: Pdf } = $props()

  const now = $derived(settings.current)
  const scrolls = $derived((pdf ? now.pdf_layout : now.layout) === 'scroll')

  const scroll = { value: 'scroll', label: 'Scroll', picture: 'M7 1v9h14V1M7 27V14h14v13' } as const
  const onePage = 'M6 4h16v20H6z'
  const twoPages = 'M1.5 5H14v18H1.5zM14 5h12.5v18H14z'
  const pdfLayouts = [
    scroll,
    { value: 'one', label: 'One page', picture: onePage },
    { value: 'two', label: 'Two pages', picture: twoPages },
  ] as const
  const bookLayouts = [scroll, { value: 'pages', label: 'Pages', picture: twoPages }] as const

  /** Stored as two settings, from when pages could also scroll in pairs. */
  const pdfLayout = $derived(now.pdf_layout === 'scroll' ? 'scroll' : now.two_pages ? 'two' : 'one')
  const setPdfLayout = (layout: typeof pdfLayout) =>
    settings.set({ pdf_layout: layout === 'scroll' ? 'scroll' : 'pages', two_pages: layout === 'two' })

  const percent = (value: number) => `${Math.round(value * 100)}%`
  const lines = (value: number) => (value ? `${value} ${value === 1 ? 'line' : 'lines'}` : 'Off')
</script>

<div>
  <ThemePicker />

  {#if pdf}
    <Tiles label="Layout" options={pdfLayouts} value={pdfLayout} onchange={setPdfLayout} />
    <Choice
      label="Fit"
      options={[
        { value: 'page-width', label: 'Width' },
        { value: 'page-fit', label: 'Page' },
      ]}
      value={pdf.fitted}
      onchange={(size) => pdf.fit(size)}
    />
  {:else}
    <Tiles label="Layout" options={bookLayouts} value={now.layout} onchange={(layout) => settings.set({ layout })} />
    {#if !scrolls}
      <Choice
        label="Columns"
        options={[1, 2, 3].map((n) => ({ value: n, label: String(n) }))}
        value={now.columns}
        onchange={(columns) => settings.set({ columns })}
      />
    {/if}
  {/if}

  <section>
    {#if !pdf}
      <Select label="Font" options={fontChoices} value={now.font} onchange={(font) => settings.set({ font })} />
      <Slider label="Size" value={now.size} min={12} max={48} step={1} onchange={(size) => settings.set({ size })} />
    {/if}
    {#if scrolls}
      <Slider
        label="Scroll speed"
        value={now.scroll_speed}
        min={5}
        max={200}
        step={5}
        onchange={(scroll_speed) => settings.set({ scroll_speed })}
      />
    {/if}
    <Slider label="Reading ruler" value={now.ruler} min={0} max={8} step={1} format={lines} onchange={(ruler) => settings.set({ ruler })} />
  </section>

  {#if !pdf}
    <section>
      <Group title="Text" set="appearance">
        <Slider label="Weight" value={now.weight} min={300} max={800} step={50} onchange={(weight) => settings.set({ weight })} />
        <Slider
          label="Spacing"
          value={now.letter_spacing}
          min={-0.05}
          max={0.2}
          step={0.01}
          format={percent}
          onchange={(letter_spacing) => settings.set({ letter_spacing })}
        />
      </Group>
      <Group title="Paragraphs" set="appearance">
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
          label="Gap"
          value={now.paragraph_gap}
          min={0}
          max={2.5}
          step={0.1}
          format={percent}
          onchange={(paragraph_gap) => settings.set({ paragraph_gap })}
        />
        <Slider label="Indent" value={now.indent} min={0} max={4} step={0.25} format={percent} onchange={(indent) => settings.set({ indent })} />
        <Select
          label="Align"
          options={[
            { value: 'original', label: 'Original' },
            { value: 'left', label: 'Left' },
            { value: 'justify', label: 'Justify' },
          ]}
          value={now.align}
          onchange={(align) => settings.set({ align: align as typeof now.align })}
        />
        <Toggle label="Hyphens" checked={now.hyphens} onchange={(hyphens) => settings.set({ hyphens })} />
      </Group>
      <Group title="Page" set="appearance">
        <Slider label="Line length" value={now.width} min={320} max={1400} step={20} onchange={(width) => settings.set({ width })} />
        <Slider label="Margin" value={now.margin} min={0} max={160} step={4} onchange={(margin) => settings.set({ margin })} />
        {#if !scrolls}
          <Toggle label="Slide pages" checked={now.animated} onchange={(animated) => settings.set({ animated })} />
        {/if}
      </Group>
    </section>
  {/if}
</div>

<style>
  div {
    display: grid;
    gap: var(--s-4);
    padding: var(--s-3);
  }
</style>
