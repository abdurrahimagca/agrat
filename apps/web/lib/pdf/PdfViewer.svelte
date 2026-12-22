<!-- Reads PDF files. The pages keep their own look, on the colors of the theme. -->
<script lang="ts">
  import ALargeSmall from '@lucide/svelte/icons/a-large-small'
  import Maximize from '@lucide/svelte/icons/maximize'
  import MoveHorizontal from '@lucide/svelte/icons/move-horizontal'
  import MoveVertical from '@lucide/svelte/icons/move-vertical'
  import RotateCw from '@lucide/svelte/icons/rotate-cw'
  import Search from '@lucide/svelte/icons/search'
  import TableOfContents from '@lucide/svelte/icons/table-of-contents'
  import { onMount, type Component } from 'svelte'
  import type { Item } from '../api'
  import Message from '../Message.svelte'
  import { trackPosition } from '../position'
  import Appearance from '../reader/Appearance.svelte'
  import AutoScroll from '../reader/AutoScroll.svelte'
  import { scrollSteadily } from '../reader/auto-scroll'
  import Contents from '../reader/Contents.svelte'
  import { listen } from '../reader/input'
  import Layout from '../reader/Layout.svelte'
  import Progress from '../reader/Progress.svelte'
  import Ruler from '../reader/Ruler.svelte'
  import { settings } from '../reader/settings.svelte'
  import { isDark, PAPER } from '../reader/themes'
  import IconButton from '../ui/IconButton.svelte'
  import Zoom from '../ui/Zoom.svelte'
  import Frame from '../viewers/Frame.svelte'
  import Find from './Find.svelte'
  import { headingAt } from './outline'
  import Password from './Password.svelte'
  import { Pdf } from './pdf.svelte'

  let { file }: { file: Item } = $props()

  type Panel = 'contents' | 'search' | 'appearance'

  let area = $state() as HTMLElement
  let container = $state() as HTMLDivElement
  let pdf = $state.raw<Pdf>()
  let failed = $state(false)
  let panel = $state<Panel | null>(null)
  let focused = $state(false)
  let controls = $state(false)
  let playing = $state(false)
  let pointer = $state(0)

  const now = $derived(settings.current)
  const theme = $derived(settings.theme)
  const inPages = $derived(now.pdf_layout === 'pages')
  const isOpen = $derived(!!pdf?.pageCount)
  const heading = $derived(pdf && headingAt(pdf.outline, pdf.page))
  /** How the theme gets onto the pages. White paper needs nothing, which is also the fastest. */
  const tint = $derived(isDark(theme) ? 'dark' : theme.background === PAPER.background && !theme.image_id ? null : 'light')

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
    listen(area, area, { ontap, onwheel, onkey: () => {}, onpointer: (y) => (pointer = y) })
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
    if (isOpen) pdf!.setLayout(inPages, now.two_pages)
  })

  $effect(() => {
    if (playing && !inPages) return scrollSteadily((distance) => container.scrollBy(0, distance))
  })

  function show(next: Panel) {
    panel = panel === next ? null : next
  }

  /** In pages, the edges turn them. Anywhere else, a click shows or hides the controls in focus mode. */
  function ontap(side: 'left' | 'middle' | 'right') {
    if (inPages && side === 'left') pdf?.previous()
    else if (inPages && side === 'right') pdf?.next()
    else {
      controls = !controls
      if (focused && !controls) panel = null
    }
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
    '/': () => show('search'),
    f: () => (focused = !focused),
    p: () => (playing = !playing),
    Escape: () => (panel ? (panel = null) : (focused = false)),
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return
    if ((e.target as Element).closest?.('input, [role=menu]') && e.key !== 'Escape') return
    if (e.key === ' ' && (e.target as Element).closest?.('button, a')) return
    const action = keys[e.key === ' ' && e.shiftKey ? 'Shift ' : e.key]
    if (!action) return
    e.preventDefault()
    action()
  }
</script>

<svelte:window {onkeydown} onpagehide={position.flush} />

{#snippet tool(name: Panel, label: string, icon: Component)}
  <IconButton {icon} {label} pressed={panel === name} onclick={() => show(name)} />
{/snippet}

{#snippet side()}
  {#if panel === 'contents'}
    <Contents items={pdf!.outline} current={heading} onopen={pdf!.goToHeading} />
  {:else if panel === 'search'}
    <Find pdf={pdf!} />
  {:else}
    <Appearance kind="pdf" />
  {/if}
{/snippet}

{#snippet progress()}
  <Progress
    label={pdf!.scans.reading === pdf!.page ? 'Reading text' : (heading?.label ?? '')}
    value={(pdf!.page - 1) / Math.max(1, pdf!.pageCount - 1)}
    text="{pdf!.page} / {pdf!.pageCount}"
    onseek={(value) => pdf!.goToPage(1 + Math.round(value * (pdf!.pageCount - 1)))}
  >
    <span class="zoom"><Zoom zoom={pdf!.zoom} onzoom={pdf!.zoomTo} /></span>
    {#if !inPages}<AutoScroll bind:playing />{/if}
  </Progress>
{/snippet}

<Frame
  {file}
  actions={isOpen
    ? [
        { label: 'Fit width', icon: MoveHorizontal, onselect: () => pdf!.fit('page-width') },
        { label: 'Fit page', icon: MoveVertical, onselect: () => pdf!.fit('page-fit') },
        { label: 'Rotate', icon: RotateCw, onselect: pdf!.rotate },
      ]
    : []}
  bind:focused
  {controls}
>
  {#snippet tools()}
    {#if isOpen}
      {#if pdf!.outline.length}{@render tool('contents', 'Contents', TableOfContents)}{/if}
      {@render tool('search', 'Search', Search)}
      {@render tool('appearance', 'Appearance', ALargeSmall)}
      <IconButton icon={Maximize} label="Focus" pressed={focused} onclick={() => (focused = !focused)} />
    {/if}
  {/snippet}

  {#if failed}
    <Message text="Can't open this file" />
  {:else}
    <Layout {focused} {controls} bind:area panel={isOpen && panel ? side : undefined} footer={isOpen ? progress : undefined}>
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
  /* A pinch does this on touch screens. */
  @media (hover: none) {
    .zoom {
      display: none;
    }
  }
</style>
