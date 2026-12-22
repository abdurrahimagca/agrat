<!-- Writes Markdown and plain text, and saves by itself. It looks the way documents do in the reader. -->
<script lang="ts">
  import ALargeSmall from '@lucide/svelte/icons/a-large-small'
  import BookOpen from '@lucide/svelte/icons/book-open'
  import Heading from '@lucide/svelte/icons/heading'
  import Maximize from '@lucide/svelte/icons/maximize'
  import Plus from '@lucide/svelte/icons/plus'
  import RotateCw from '@lucide/svelte/icons/rotate-cw'
  import Search from '@lucide/svelte/icons/search'
  import { openSearchPanel } from '@codemirror/search'
  import { EditorState, type Text } from '@codemirror/state'
  import { EditorView } from '@codemirror/view'
  import { onMount } from 'svelte'
  import type { Item } from '../api'
  import Message from '../Message.svelte'
  import Appearance from '../reader/Appearance.svelte'
  import { fontOf } from '../reader/fonts'
  import Layout from '../reader/Layout.svelte'
  import { settings } from '../reader/settings.svelte'
  import IconButton from '../ui/IconButton.svelte'
  import Menu from '../ui/Menu.svelte'
  import Frame from '../viewers/Frame.svelte'
  import { baseExtensions, optional, optionalExtensions } from './extensions'
  import { INSERTS, keyLabel, STYLES, type Format } from './formats'
  import { TextFile } from './text-file.svelte'

  let { file, autofocus, onread }: { file: Item; autofocus: boolean; onread: () => void } = $props()

  let area = $state<HTMLElement>()
  let view = $state.raw<EditorView>()
  let failed = $state(false)
  let styling = $state(false) // Whether the Appearance panel is open.
  let focused = $state(false)
  let controls = $state(false)
  let words = $state(0)

  // svelte-ignore state_referenced_locally
  const text = new TextFile(file.id)
  const isMarkdown = $derived(file.format === 'md')
  const now = $derived(settings.current)
  const font = $derived(fontOf(now.font))
  const states = { saved: 'Saved', saving: 'Saving', failed: 'Not saved', conflict: 'Not saved' }

  onMount(() => {
    const opening = open()
    opening.catch((err) => {
      console.error(err)
      failed = true
    })
    return () => {
      text.flush()
      opening.then((opened) => opened.destroy()).catch(() => {})
    }
  })

  async function open() {
    const opened = new EditorView({ parent: area, state: createState(await text.load()) })
    // Start where the reader was. Progress is where its page ended.
    const { doc } = opened.state
    const { from } = doc.lineAt(Math.floor((file.progress ?? 0) * doc.length))
    opened.dispatch({ selection: { anchor: from }, effects: EditorView.scrollIntoView(from, { y: 'end' }) })
    if (autofocus || !doc.length) opened.focus()
    return (view = opened)
  }

  function createState(doc: string) {
    const onchange = EditorView.updateListener.of((update) => {
      if (!update.docChanged) return
      text.change(update.state.doc)
      countSoon(update.state.doc)
      controls = false
    })
    const state = EditorState.create({
      doc,
      extensions: [
        baseExtensions(isMarkdown),
        optional.of(optionalExtensions(now, isMarkdown)),
        EditorView.contentAttributes.of({ 'aria-label': file.name }),
        onchange,
      ],
    })
    words = count(state.doc)
    return state
  }

  $effect(() => {
    view?.dispatch({ effects: optional.reconfigure(optionalExtensions(now, isMarkdown)) })
  })

  // The sizes are CSS variables, so the editor has to be told when they change.
  $effect(() => {
    void [now.size, now.line_height, now.letter_spacing, now.weight, now.width, now.margin, font]
    view?.requestMeasure()
  })

  let counting: ReturnType<typeof setTimeout> | undefined
  function countSoon(doc: Text) {
    clearTimeout(counting)
    counting = setTimeout(() => (words = count(doc)), 300)
  }

  const count = (doc: Text) => doc.toString().match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'’-]*/gu)?.length ?? 0

  function apply({ run }: Format) {
    if (view) run(view)
    view?.focus()
  }

  const toActions = (formats: Format[]) =>
    formats.map((format) => ({
      label: format.label,
      icon: format.icon,
      keys: format.key && keyLabel(format.key),
      onselect: () => apply(format),
    }))

  /** The reader opens what's on the server, so everything has to be saved first. */
  async function read() {
    await text.flush()
    if (text.state === 'saved') onread()
  }

  async function loadOtherVersion() {
    const other = await text.load()
    view?.setState(createState(other))
  }

  /** Another device may have changed the file while this page was in the background. */
  async function onvisibilitychange() {
    if (document.visibilityState === 'hidden') return text.flush()
    if (await text.isOutdated().catch(() => false)) await loadOtherVersion()
  }

  function onbeforeunload(e: BeforeUnloadEvent) {
    if (text.state === 'saved') return
    text.flush()
    e.preventDefault()
  }

  const showControls = () => (controls = true)

  /** Safari also reports a move when the text scrolls under a pointer that stays where it is. */
  function onpointermove(e: PointerEvent) {
    if (e.movementX || e.movementY) showControls()
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key !== 'Escape' || e.defaultPrevented) return
    if (styling) styling = false
    else focused = false
  }
</script>

<svelte:window {onbeforeunload} {onkeydown} ononline={() => text.flush()} />
<svelte:document {onvisibilitychange} />

{#if font?.css}
  <svelte:element this={'style'}>{font.css}</svelte:element>
{/if}

{#snippet side()}
  <Appearance kind="text editor" />
{/snippet}

{#snippet status()}
  <div class="status meta">
    <span>{words} {words === 1 ? 'word' : 'words'}</span>
    <span role="status">{states[text.state]}</span>
    {#if text.state === 'failed'}
      <IconButton icon={RotateCw} label="Try again" onclick={() => text.flush()} />
    {/if}
  </div>
{/snippet}

<Frame
  {file}
  actions={[{ label: 'Find and replace', icon: Search, keys: keyLabel('Mod-f'), onselect: () => view && openSearchPanel(view) }]}
  bind:focused
  {controls}
>
  {#snippet tools()}
    {#if view}
      {#if isMarkdown}
        <Menu label="Style" icon={Heading} actions={toActions(STYLES)} />
        <Menu label="Insert" icon={Plus} actions={toActions(INSERTS)} />
      {/if}
      <IconButton icon={BookOpen} label="Read" onclick={read} />
      <IconButton icon={ALargeSmall} label="Appearance" pressed={styling} onclick={() => (styling = !styling)} />
      <IconButton icon={Maximize} label="Focus" pressed={focused} onclick={() => (focused = !focused)} />
    {/if}
  {/snippet}

  {#if failed}
    <Message text="Can't open this file" />
  {:else}
    <!-- In focus mode, typing hides the controls and moving the pointer brings them back. -->
    <div class="editor" role="presentation" {onpointermove} onpointerdown={showControls}>
      {#if text.state === 'conflict'}
        <div class="conflict" role="alert">
          <span>Changed on another device</span>
          <button class="btn outline" onclick={loadOtherVersion}>Use that version</button>
          <button class="btn outline" onclick={() => text.overwrite()}>Keep this one</button>
        </div>
      {/if}
      <div
        class="document"
        style:--text={settings.theme.text}
        style:--link={settings.theme.link}
        style:--family={font?.family ?? 'var(--font)'}
        style:--size="{now.size}px"
        style:--weight={now.weight}
        style:--line-height={now.line_height}
        style:--letter-spacing="{now.letter_spacing}em"
        style:--width="{now.width}px"
        style:--margin="{now.margin}px"
      >
        <Layout {focused} {controls} bind:area panel={styling ? side : undefined} footer={status} />
      </div>
    </div>
  {/if}
</Frame>

<style>
  .editor {
    display: flex;
    flex-direction: column;
    min-height: 0;
  }
  .document {
    flex: 1;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
    min-height: 0;
  }
  .conflict {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-2);
    padding: var(--s-2) var(--s-4);
    background: var(--highlight);
  }
  .conflict span {
    margin-right: auto;
  }
  .status {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--s-4);
    min-height: var(--control-h);
  }
</style>
