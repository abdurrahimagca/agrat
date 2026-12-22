<!-- Reads books and text files, in pages or as one long scroll. -->
<script lang="ts">
  import ALargeSmall from '@lucide/svelte/icons/a-large-small'
  import Maximize from '@lucide/svelte/icons/maximize'
  import Pause from '@lucide/svelte/icons/pause'
  import Play from '@lucide/svelte/icons/play'
  import SearchIcon from '@lucide/svelte/icons/search'
  import TableOfContents from '@lucide/svelte/icons/table-of-contents'
  import type { Place, View } from 'foliate-js/view.js'
  import { onMount, type Component } from 'svelte'
  import { contentUrl, type Item } from '../api'
  import Message from '../Message.svelte'
  import { trackPosition } from '../position'
  import IconButton from '../ui/IconButton.svelte'
  import Frame from '../viewers/Frame.svelte'
  import Appearance from './Appearance.svelte'
  import { autoScroll } from './auto-scroll'
  import Contents from './Contents.svelte'
  import { hideTaps, listen, type ReaderInput } from './input'
  import { openBook } from './open'
  import Ruler from './Ruler.svelte'
  import Search from './Search.svelte'
  import { settings } from './settings.svelte'
  import { documentStyles } from './styles'
  import { isDark } from './themes'

  let { file }: { file: Item } = $props()

  type Panel = 'contents' | 'search' | 'appearance'

  let area = $state() as HTMLElement
  let view = $state.raw<View>()
  let place = $state.raw<Place>()
  let failed = $state(false)
  let panel = $state<Panel | null>(null)
  let focused = $state(false)
  let controls = $state(false)
  let playing = $state(false)
  let pointer = $state(0)

  const theme = $derived(settings.theme)
  const toc = $derived(view?.book.toc ?? [])
  const scrolls = $derived(settings.current.layout === 'scroll' && !view?.isFixedLayout)
  const percent = $derived(`${Math.round((place?.fraction ?? 0) * 100)}%`)
  const chapter = $derived(place?.tocItem?.label.trim() ?? '')

  // svelte-ignore state_referenced_locally
  const position = trackPosition(file)

  onMount(() => {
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
    if (view && playing && scrolls) return autoScroll(view, () => settings.current.scroll_speed)
  })

  // In focus mode the chapter and progress are printed at the foot of the page, like in a book.
  $effect(() => {
    const feet = place && view?.renderer.feet
    if (!feet?.length) return
    feet[0]!.textContent = focused ? chapter : ''
    feet.at(-1)!.textContent = focused ? percent : ''
  })

  function show(next: Panel) {
    panel = panel === next ? null : next
  }

  function changeSize(by: number) {
    settings.set({ size: Math.min(48, Math.max(12, settings.current.size + by)) })
  }

  /** Escape closes one thing at a time. */
  function back() {
    if (panel) panel = null
    else focused = false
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
    '/': () => show('search'),
    f: () => (focused = !focused),
    p: () => (playing = !playing),
    Escape: back,
  }

  function onkey(e: KeyboardEvent) {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return
    if ((e.target as Element).closest?.('input, [role=menu]') && e.key !== 'Escape') return
    if (e.key === ' ' && (e.target as Element).closest?.('button, a')) return
    const action = keys[e.key === ' ' && e.shiftKey ? 'Shift ' : e.key]
    if (!action) return
    e.preventDefault()
    action()
  }

  let turned = -Infinity

  const input: ReaderInput = {
    onkey,
    onpointer: (y) => (pointer = y),
    ontap(side) {
      if (side === 'left') view?.goLeft()
      else if (side === 'right') view?.goRight()
      else {
        controls = !controls
        if (focused && !controls) panel = null
      }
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

<svelte:window onkeydown={onkey} onpagehide={position.flush} />

{#snippet tool(name: Panel, label: string, icon: Component)}
  <IconButton {icon} {label} pressed={panel === name} onclick={() => show(name)} />
{/snippet}

<Frame {file} bind:focused {controls}>
  {#snippet tools()}
    {#if view}
      {#if toc.length}{@render tool('contents', 'Contents', TableOfContents)}{/if}
      {@render tool('search', 'Search', SearchIcon)}
      {#if !view.isFixedLayout}{@render tool('appearance', 'Appearance', ALargeSmall)}{/if}
      <IconButton icon={Maximize} label="Focus" pressed={focused} onclick={() => (focused = !focused)} />
    {/if}
  {/snippet}

  {#if failed}
    <Message text="Can't open this file" />
  {:else}
    <div class={['reader', { focused, controls }]}>
      <div
        class="area"
        bind:this={area}
        {@attach (node) => listen(node, node, input)}
        style:background-color={theme.background}
        style:background-image={theme.image_id && `url(${contentUrl(theme.image_id)})`}
        style:color={theme.text}
        style:color-scheme={isDark(theme) ? 'dark' : 'light'}
        style:--dim="color-mix(in srgb, {theme.background} 75%, transparent)"
      >
        {#if settings.current.ruler}
          <Ruler y={pointer} height={settings.current.ruler * settings.current.size * settings.current.line_height} />
        {/if}
      </div>

      {#if panel && view}
        <aside>
          {#if panel === 'contents'}
            <Contents items={toc} current={place?.tocItem} onopen={(item) => view?.goTo(item.href)} />
          {:else if panel === 'search'}
            <Search {view} />
          {:else}
            <Appearance />
          {/if}
        </aside>
      {/if}

      {#if place && (!focused || controls)}
        <footer>
          <span class="meta chapter">{chapter}</span>
          <input
            type="range"
            aria-label="Progress"
            min="0"
            max="1"
            step="0.001"
            value={place.fraction}
            onchange={(e) => view?.goToFraction(e.currentTarget.valueAsNumber)}
          />
          <span class="end">
            <span class="meta">{percent}</span>
            {#if scrolls}
              <IconButton
                icon={playing ? Pause : Play}
                label={playing ? 'Pause scrolling' : 'Scroll automatically'}
                onclick={() => (playing = !playing)}
              />
            {/if}
          </span>
        </footer>
      {/if}
    </div>
  {/if}
</Frame>

<style>
  .reader {
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    grid-template-rows: minmax(0, 1fr) auto;
    min-height: 0;
  }
  .area {
    position: relative;
    overflow: hidden;
    background-size: cover;
    background-position: center;
  }
  .area :global(foliate-view) {
    display: block;
    height: 100%;
  }
  .area :global(foliate-view::part(foot)) {
    font-size: var(--text-meta);
  }
  aside {
    width: var(--sidebar-w);
    padding: var(--s-4);
    overflow-y: auto;
    background: var(--panel);
  }
  footer {
    grid-column: 1 / -1;
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 2fr) minmax(0, 1fr);
    align-items: center;
    gap: var(--s-4);
    min-height: var(--control-h);
  }
  .end {
    display: flex;
    justify-content: end;
    align-items: center;
  }
  .chapter {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  input {
    accent-color: var(--ink);
  }
  /* Over the text, so it doesn't move when the controls come and go. */
  .focused footer {
    position: absolute;
    inset: auto 0 0;
    padding: var(--s-2) var(--s-5);
    background: var(--sheet);
    border-top: var(--border) solid var(--rule);
  }
  .focused aside {
    padding-block: calc(var(--s-9) + var(--s-4)); /* Clear of the controls. */
  }
  @media (max-width: 800px) {
    aside {
      position: absolute;
      inset: 0 0 0 auto;
      max-width: 100%;
    }
  }
</style>
