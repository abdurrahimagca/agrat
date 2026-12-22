<!-- Reads PDF files. The pages keep their own look, on the colors of the theme. -->
<script lang="ts">
  import ALargeSmall from '@lucide/svelte/icons/a-large-small'
  import Maximize from '@lucide/svelte/icons/maximize'
  import RotateCw from '@lucide/svelte/icons/rotate-cw'
  import Search from '@lucide/svelte/icons/search'
  import TableOfContents from '@lucide/svelte/icons/table-of-contents'
  import { onMount } from 'svelte'
  import type { Item } from '../api'
  import Message from '../Message.svelte'
  import { trackPosition } from '../position'
  import Appearance from '../reader/Appearance.svelte'
  import AutoScroll from '../reader/AutoScroll.svelte'
  import { scrollSteadily } from '../reader/auto-scroll'
  import Contents from '../reader/Contents.svelte'
  import { listen, press } from '../reader/input'
  import Layout from '../reader/Layout.svelte'
  import ProgressBar from '../reader/ProgressBar.svelte'
  import Ruler from '../reader/Ruler.svelte'
  import { settings } from '../reader/settings.svelte'
  import { isDark, PAPER } from '../reader/themes'
  import IconButton from '../ui/IconButton.svelte'
  import Zoom from '../ui/Zoom.svelte'
  import { Controls } from '../viewers/controls.svelte'
  import Frame from '../viewers/Frame.svelte'
  import Find from './Find.svelte'
  import { headingAt, type Heading } from './outline'
  import Password from './Password.svelte'
  import { Pdf } from './pdf.svelte'

  let { file }: { file: Item } = $props()

  let area = $state() as HTMLElement
  let container = $state() as HTMLDivElement
  let pdf = $state.raw<Pdf>()
  let failed = $state(false)
  let playing = $state(false)
  let pointer = $state(0)
  const controls = new Controls()

  const now = $derived(settings.current)
  const theme = $derived(settings.theme)
  const inPages = $derived(now.pdf_layout === 'pages')
  const isOpen = $derived(!!pdf?.pageCount)
  const heading = $derived(pdf && headingAt(pdf.outline, pdf.page))
  /** How the theme gets onto the pages. White paper needs nothing, which is also the fastest. */
  const tint = $derived(isDark(theme) ? 'dark' : theme.background === PAPER.background && !theme.image_id ? null : 'light')

  const views = $derived.by(() => {
    if (!isOpen) return []
    const search = { label: 'Search', icon: Search, onselect: () => controls.toggle('search') }
    const contents = { label: 'Contents', icon: TableOfContents, onselect: () => controls.toggle('contents') }
    const focus = { label: 'Focus', icon: Maximize, onselect: controls.toggleFocus }
    return [search, ...(pdf!.outline.length ? [contents] : []), ...(controls.focused ? [] : [focus])]
  })

  // svelte-ignore state_referenced_locally
  const position = trackPosition(file)

  onMount(() => {
    const opened = new Pdf(container, file)
    pdf = opened
    opened
      .open(file.position, (place) => position.set(place, opened.page / opened.pageCount))
      .catch((err) => {
        console.error(err)
        failed = true
      })
    listen(area, area, { ontap, onwheel, onpointer, onkey: () => {} })
    const resizing = new ResizeObserver(() => opened.resize())
    resizing.observe(container)
    container.focus()
    return () => {
      position.flush()
      resizing.disconnect()
      opened.close()
    }
  })

  $effect(() => {
    if (isOpen) pdf!.setLayout(inPages, inPages && now.two_pages)
  })

  $effect(() => {
    if (playing && !inPages) return scrollSteadily((distance) => container.scrollBy(0, distance))
  })

  function goToHeading(heading: Heading) {
    controls.open = null
    pdf?.goToHeading(heading)
  }

  function onpointer(y: number, byTouch: boolean) {
    pointer = y
    if (!byTouch) controls.point(y, area.clientHeight)
  }

  /** In pages, the edges turn them. Anywhere else, a tap shows or hides the controls. */
  function ontap(side: 'left' | 'middle' | 'right', byTouch: boolean) {
    if (controls.open) controls.open = null
    else if (inPages && side === 'left') pdf?.previous()
    else if (inPages && side === 'right') pdf?.next()
    else if (byTouch) controls.tapped = !controls.tapped
  }

  let turned = -Infinity

  /** When a whole page fits, the wheel turns pages, one at a time. */
  function onwheel(e: WheelEvent) {
    const now = performance.now()
    const fits = container.scrollHeight <= container.clientHeight + 1
    if (!inPages || !fits || e.ctrlKey || e.metaKey || Math.abs(e.deltaY) < 10 || now - turned < 400) return
    turned = now
    if (e.deltaY > 0) pdf?.next()
    else pdf?.previous()
  }

  /** Moves by a screen, or by a page when they're shown one at a time. */
  function move(direction: 1 | -1) {
    if (!inPages) container.scrollBy({ top: direction * container.clientHeight * 0.9, behavior: 'smooth' })
    else if (direction > 0) pdf?.next()
    else pdf?.previous()
  }

  const keys: Record<string, () => void> = {
    ArrowLeft: () => pdf?.previous(),
    ArrowRight: () => pdf?.next(),
    PageUp: () => move(-1),
    PageDown: () => move(1),
    ' ': () => move(1),
    'Shift ': () => move(-1),
    '+': () => pdf?.zoomTo(pdf.zoom * 1.1),
    '=': () => pdf?.zoomTo(pdf.zoom * 1.1),
    '-': () => pdf?.zoomTo(pdf.zoom / 1.1),
    '/': () => controls.toggle('search'),
    f: controls.toggleFocus,
    p: () => (playing = !playing),
    Escape: controls.back,
  }
</script>

<svelte:window onkeydown={(e) => press(e, keys)} onpagehide={position.flush} />

{#snippet bar()}
  <ProgressBar
    label="Page"
    value={pdf!.page}
    min={1}
    max={pdf!.pageCount}
    step={1}
    text="{pdf!.page} / {pdf!.pageCount}"
    onseek={(page) => pdf!.goToPage(page)}
  >
    <span class="zoom"><Zoom zoom={pdf!.zoom} onzoom={pdf!.zoomTo} /></span>
    {#if !inPages}<AutoScroll bind:playing />{/if}
  </ProgressBar>
{/snippet}

<Frame {file} {controls} {views} actions={isOpen ? [{ label: 'Rotate', icon: RotateCw, onselect: pdf!.rotate }] : []}>
  {#snippet tools()}
    {#if isOpen}
      <IconButton
        icon={ALargeSmall}
        label="Appearance"
        pressed={controls.open === 'appearance'}
        onclick={() => controls.toggle('appearance')}
      />
    {/if}
  {/snippet}

  {#snippet panel(open)}
    {#if open === 'contents'}
      <Contents items={pdf!.outline} current={heading} onopen={goToHeading} />
    {:else if open === 'search'}
      <Find pdf={pdf!} />
    {:else}
      <Appearance pdf={pdf!} />
    {/if}
  {/snippet}

  {#if failed}
    <Message text="Can't open this file" />
  {:else}
    <Layout {controls} bind:area bar={isOpen ? bar : undefined}>
      <div class={['container', tint, { pages: inPages }]} style:--mark={theme.link} bind:this={container} tabindex="-1">
        <div class="pdfViewer"></div>
      </div>
      {#if now.ruler}
        <Ruler y={pointer} height={now.ruler * now.size * now.line_height} />
      {/if}
      {#if pdf?.password}
        <Password wrong={pdf.password === 'wrong'} onsubmit={(password) => pdf!.unlock(password)} />
      {/if}
    </Layout>
  {/if}
</Frame>

<style>
  .container {
    position: absolute;
    inset: 0;
    overflow: auto;
    outline: 0;
    touch-action: pan-x pan-y; /* A pinch zooms the pages and not the whole app. */
  }
  /* pdf.js draws its border around the page. Inside it, the text wouldn't line up with the picture. */
  .container :global(.page) {
    box-sizing: content-box;
  }
  .container :global(.canvasWrapper) {
    outline: var(--border) solid color-mix(in srgb, currentColor 15%, transparent);
  }
  .container :global(.textLayer) {
    --highlight-bg-color: color-mix(in srgb, var(--mark) 25%, transparent);
    --highlight-selected-bg-color: color-mix(in srgb, var(--mark) 55%, transparent);
  }
  /* The gap above and below would make a page that fits scroll. */
  .pages :global(.page) {
    margin-block: 0 !important;
    border-block: 0 !important;
  }
  /* Black ink on the theme's background: white disappears in a multiply. */
  .light :global(.page),
  .dark :global(.page) {
    background-color: transparent !important; /* pdf.js sets white. */
  }
  .light :global(canvas) {
    mix-blend-mode: multiply;
  }
  /* Turned to light ink on black first, because black disappears in a screen. */
  .dark :global(canvas) {
    filter: invert(1) hue-rotate(180deg) brightness(0.85);
    mix-blend-mode: screen;
  }
  /* A pinch does this on touch screens, and small ones need the room. */
  @media (hover: none), (max-width: 800px) {
    .zoom {
      display: none;
    }
  }
</style>
