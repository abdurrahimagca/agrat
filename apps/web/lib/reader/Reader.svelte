<!-- Reads books and text files, in pages or as one long scroll. -->
<script lang="ts">
  import ALargeSmall from '@lucide/svelte/icons/a-large-small'
  import Maximize from '@lucide/svelte/icons/maximize'
  import SearchIcon from '@lucide/svelte/icons/search'
  import TableOfContents from '@lucide/svelte/icons/table-of-contents'
  import type { Place, TocItem, View } from 'foliate-js/view.js'
  import { onMount } from 'svelte'
  import type { Item } from '../api'
  import Message from '../Message.svelte'
  import { trackPosition } from '../position'
  import IconButton from '../ui/IconButton.svelte'
  import { Controls } from '../viewers/controls.svelte'
  import Frame from '../viewers/Frame.svelte'
  import Appearance from './Appearance.svelte'
  import AutoScroll from './AutoScroll.svelte'
  import { scrollBook } from './auto-scroll'
  import Contents from './Contents.svelte'
  import { hideTaps, listen, press, type ReaderInput } from './input'
  import Layout from './Layout.svelte'
  import { openBook } from './open'
  import ProgressBar from './ProgressBar.svelte'
  import Ruler from './Ruler.svelte'
  import Search from './Search.svelte'
  import { settings } from './settings.svelte'
  import { documentStyles } from './styles'

  let { file }: { file: Item } = $props()

  let area = $state() as HTMLElement
  let view = $state.raw<View>()
  let place = $state.raw<Place>()
  let failed = $state(false)
  let playing = $state(false)
  let pointer = $state(0)
  const controls = new Controls()

  const theme = $derived(settings.theme)
  const toc = $derived(view?.book.toc ?? [])
  const scrolls = $derived(settings.current.layout === 'scroll' && !view?.isFixedLayout)
  const percent = $derived(`${Math.round((place?.fraction ?? 0) * 100)}%`)
  const chapter = $derived(place?.tocItem?.label.trim() ?? '')

  const views = $derived.by(() => {
    if (!view) return []
    const search = { label: 'Search', icon: SearchIcon, onselect: () => controls.toggle('search') }
    const contents = { label: 'Contents', icon: TableOfContents, onselect: () => controls.toggle('contents') }
    const focus = { label: 'Focus', icon: Maximize, onselect: controls.toggleFocus }
    return [search, ...(toc.length ? [contents] : []), ...(controls.focused ? [] : [focus])]
  })

  // svelte-ignore state_referenced_locally
  const position = trackPosition(file)

  onMount(() => {
    listen(area, area, input)
    const opening = open()
    opening.catch((err) => {
      console.error(err)
      failed = true
    })
    return () => {
      position.flush()
      opening.then((opened) => opened.close()).catch(() => {})
    }
  })

  async function open(): Promise<View> {
    const [book] = await Promise.all([openBook(file), import('foliate-js/view.js')])
    const opened = document.createElement('foliate-view') as View
    opened.addEventListener('load', (e) => {
      const { doc } = (e as CustomEvent<{ doc: Document }>).detail
      listen(doc, area, input)
      hideTaps(doc, () => !scrolls)
    })
    hideTaps(opened, () => !scrolls)
    opened.addEventListener('relocate', (e) => {
      place = (e as CustomEvent<Place>).detail
      if (view) position.set(place.cfi, place.fraction)
    })
    area.append(opened)
    await opened.open(book)
    applySettings(opened)
    await opened.init({ lastLocation: file.position, showTextStart: true })
    view = opened
    return opened
  }

  $effect(() => {
    if (view) applySettings(view)
  })

  function applySettings({ renderer, isFixedLayout }: View) {
    if (isFixedLayout) return // Comics and some picture books are laid out page by page already.
    const now = settings.current
    const layout = {
      flow: now.layout === 'scroll' ? 'scrolled' : 'paginated',
      margin: `${now.margin}px`,
      gap: '6%',
      'max-inline-size': `${now.width}px`,
      'max-block-size': '2000px',
      'max-column-count': String(now.columns),
    }
    for (const [name, value] of Object.entries(layout)) {
      if (renderer.getAttribute(name) !== value) renderer.setAttribute(name, value)
    }
    renderer.toggleAttribute('animated', now.animated)
    renderer.setStyles?.(documentStyles(now, theme))
  }

  $effect(() => {
    if (view && playing && scrolls) return scrollBook(view)
  })

  // In focus mode the chapter and progress are printed at the foot of the page, like in a book.
  $effect(() => {
    const feet = place && view?.renderer.feet
    if (!feet?.length) return
    feet[0]!.textContent = controls.focused ? chapter : ''
    feet.at(-1)!.textContent = controls.focused ? percent : ''
  })

  function goToChapter({ href }: TocItem) {
    controls.open = null
    view?.goTo(href)
  }

  function changeSize(by: number) {
    settings.set({ size: Math.min(48, Math.max(12, settings.current.size + by)) })
  }

  const keys: Record<string, () => void> = {
    ArrowLeft: () => view?.goLeft(),
    ArrowRight: () => view?.goRight(),
    PageUp: () => view?.prev(),
    PageDown: () => view?.next(),
    ' ': () => view?.next(),
    'Shift ': () => view?.prev(),
    '+': () => changeSize(1),
    '=': () => changeSize(1),
    '-': () => changeSize(-1),
    '/': () => controls.toggle('search'),
    f: controls.toggleFocus,
    p: () => (playing = !playing),
    Escape: controls.back,
  }

  let turned = -Infinity

  const input: ReaderInput = {
    onkey: (e) => press(e, keys),
    onpointer(y, byTouch) {
      pointer = y
      if (!byTouch) controls.point(y, area.clientHeight)
    },
    ontap(side, byTouch) {
      if (controls.open) controls.open = null
      else if (side === 'left') view?.goLeft()
      else if (side === 'right') view?.goRight()
      else if (byTouch) controls.tapped = !controls.tapped
    },
    /** In pages, the wheel turns one page at a time, however long a trackpad keeps gliding. */
    onwheel(e) {
      const now = performance.now() // Not e.timeStamp: each chapter's frame has its own clock.
      if (scrolls || e.ctrlKey || Math.abs(e.deltaY) < 10 || now - turned < 400) return
      turned = now
      if (e.deltaY > 0) view?.next()
      else view?.prev()
    },
  }
</script>

<svelte:window onkeydown={input.onkey} onpagehide={position.flush} />

{#snippet bar()}
  <ProgressBar label="Progress" value={place!.fraction} text={percent} onseek={(fraction) => view?.goToFraction(fraction)}>
    {#if scrolls}<AutoScroll bind:playing />{/if}
  </ProgressBar>
{/snippet}

<Frame {file} {controls} {views}>
  {#snippet tools()}
    {#if view && !view.isFixedLayout}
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
      <Contents items={toc} current={place?.tocItem} onopen={goToChapter} />
    {:else if open === 'search'}
      <Search view={view!} />
    {:else}
      <Appearance />
    {/if}
  {/snippet}

  {#if failed}
    <Message text="Can't open this file" />
  {:else}
    <Layout {controls} bind:area bar={place ? bar : undefined}>
      {#if settings.current.ruler}
        <Ruler y={pointer} height={settings.current.ruler * settings.current.size * settings.current.line_height} />
      {/if}
    </Layout>
  {/if}
</Frame>

<style>
  :global(foliate-view) {
    display: block;
    height: 100%;
  }
  :global(foliate-view::part(foot)) {
    font-size: var(--text-meta);
  }
</style>
