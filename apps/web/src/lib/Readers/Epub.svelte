<script lang="ts">
  import { onMount } from 'svelte'
  import type { View, Entry, Book } from 'foliate-js/view.js'

  let { url, itemId }: { url: string; itemId: string } = $props()
  let host: HTMLDivElement
  let view: View | undefined
  let toc = $state<Entry[]>([])
  let cfi = $state('')
  let failed = $state(false)

  function flatten(entries: Entry[]): Entry[] {
    return entries.flatMap(entry => [...(entry.href ? [entry] : []), ...flatten(entry.subitems ?? [])])
  }

  const documents = new Map<number, WeakRef<Document>>()

  function toViewport(doc: Document, range: Range) {
    const box = range.getBoundingClientRect()
    const iframe = doc.defaultView?.frameElement
    if (!iframe) return
    const frame = iframe.getBoundingClientRect()
    const x = frame.width / iframe.clientWidth
    const y = frame.height / iframe.clientHeight
    return new DOMRect(box.x * x + frame.x, box.y * y + frame.y, box.width * x, box.height * y)
  }

  function resolve(e: Event) {
    if (!view) return
    const { cfi, report } = (e as CustomEvent).detail
    try {
      const { index, anchor } = view.resolveCFI(cfi)
      const doc = documents.get(index)?.deref()
      if (!doc) return
      const rect = toViewport(doc, anchor(doc))
      if (rect) report(rect)
    } catch {
      // The CFI may point into a section removed in another edition.
    }
  }

  function observeSelection(event: Event) {
    const { doc, index } = (event as CustomEvent<{doc: Document; index: number}>).detail
    documents.set(index, new WeakRef(doc))
    doc.addEventListener('keydown', e => {
      if (!e.altKey || !['KeyH', 'KeyC', 'KeyL'].includes(e.code)) return
      e.preventDefault()
      host.dispatchEvent(new CustomEvent('agrat:epub-key', {
        bubbles: true, detail: { code: e.code, altKey: true },
      }))
    })
    doc.addEventListener('selectionchange', () => {
      const selection = doc.getSelection()
      if (!view || !selection?.rangeCount || selection.isCollapsed) return
      const range = selection.getRangeAt(0)
      const rect = toViewport(doc, range)
      if (!rect) return
      host.dispatchEvent(new CustomEvent('agrat:epub-selection', {
        bubbles: true, detail: { cfi: view.getCFI(index, range), quote: selection.toString(), rect },
      }))
    })
  }

  onMount(() => {
    const controller = new AbortController()
    const { signal } = controller
    host.addEventListener('agrat:epub-resolve', resolve, { signal })
    let book: Book | undefined
    let target = ''
    let ready = false
    function navigate(e: Event) {
      const detail = (e as CustomEvent).detail
      const next = detail.anchor?.cfi ?? detail.cfi
      if ((detail.id ?? detail.itemId) !== itemId || !next) return
      target = next
      if (ready) void view?.goTo(target)
    }
    window.addEventListener('agrat:navigate', navigate, { signal })
    window.addEventListener('agrat:locate', navigate, { signal })
    async function open() {
      const [response, { View, makeBook }, { default: purifier }] = await Promise.all([
        fetch(url, { signal }), import('foliate-js/view.js'), import('dompurify'),
      ])
      if (!response.ok) throw new Error(response.statusText)
      book = await makeBook(new File([await response.blob()], 'book.epub'))
      if (signal.aborted) return book.destroy()

      // Foliate renders blob URLs in same-origin frames. Never run book code.
      book.transformTarget.addEventListener('data', e => {
        const data = (e as CustomEvent).detail
        if (!/^(text\/html|application\/xhtml\+xml|image\/svg\+xml)/i.test(data.type)) return
        const svg = data.type === 'image/svg+xml'
        data.data = Promise.resolve(data.data).then(async value => {
          const markup = typeof value === 'string' ? value : await new Blob([value]).text()
          const viewport = markup.match(/<meta\s+[^>]*name=["']viewport["'][^>]*>/i)?.[0] ?? ''
          const width = /width\s*=\s*(\d+)/i.exec(viewport)?.[1]
          const height = /height\s*=\s*(\d+)/i.exec(viewport)?.[1]
          const clean = purifier.sanitize(markup, {
            WHOLE_DOCUMENT: !svg,
            USE_PROFILES: { html: !svg, svg: true },
            ALLOWED_URI_REGEXP: /^(?:blob:|#|[^:/?#]+(?:[/?#]|$))/i,
            FORBID_TAGS: ['form', 'input', 'button', 'meta', 'base', 'foreignObject'],
          })
          if (svg) return clean
          const policy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src blob: data:; style-src 'unsafe-inline' blob:; font-src blob: data:; media-src blob:; base-uri 'none'; form-action 'none'">`
          const size = width && height ? `<meta name="viewport" content="width=${width}, height=${height}">` : ''
          return clean.replace(/<head[^>]*>/i, match => match + policy + size)
        })
        if (!svg) data.type = 'text/html'
      })
      view = new View()
      host.append(view)
      view.addEventListener('external-link', e => e.preventDefault())
      view.addEventListener('load', observeSelection)
      view.addEventListener('relocate', e => cfi = (e as CustomEvent).detail.cfi)
      await view.open(book)
      if (signal.aborted) return view.close()
      toc = flatten(book.toc ?? [])
      if (!view.isFixedLayout) {
        const token = getComputedStyle(host)
        view.renderer.setAttribute('max-inline-size', token.getPropertyValue('--measure'))
        view.renderer.setStyles?.(`body{font-size:${token.getPropertyValue('--text-read')}!important;
          color:${token.getPropertyValue('--ink')}!important;background:${token.getPropertyValue('--sheet')}!important;
          line-height:${token.getPropertyValue('--leading-body')}!important}`)
      }
      const initial = target
      await view.init({ lastLocation: initial || undefined, showTextStart: true })
      ready = true
      if (target !== initial) await view.goTo(target)
    }
    open().catch(() => { if (!signal.aborted) failed = true })
    return () => {
      controller.abort()
      view?.close()
      book?.destroy()
    }
  })
</script>

<section class="reader" aria-label="EPUB">
  {#if failed}
    <p role="alert">EPUB unavailable</p>
  {:else}
    <nav aria-label="EPUB navigation">
      <button aria-label="Previous page" onclick={() => view?.prev()}>‹</button>
      {#if toc.length}
        <select aria-label="Contents" onchange={e => view?.goTo(e.currentTarget.value)}>
          <option disabled selected value="">Contents</option>
          {#each toc as entry}<option value={entry.href}>{entry.label}</option>{/each}
        </select>
      {/if}
      <button aria-label="Next page" onclick={() => view?.next()}>›</button>
    </nav>
  {/if}
  <div bind:this={host} data-anchor-kind="epub" data-cfi={cfi}></div>
</section>

<style>
  div { flex: 1; min-height: 0; }
  div :global(foliate-view) { display: block; height: 100%; }
  select { max-width: 70%; }
</style>
