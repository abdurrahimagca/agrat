<script lang="ts">
  import { onMount, tick } from 'svelte'
  import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
  import type { PDFDocumentProxy, RenderTask, TextLayer } from 'pdfjs-dist'
  import { BitmapCache, density } from './cache'

  let { url, itemId }: { url: string; itemId: string } = $props()
  let scroller: HTMLDivElement
  let count = $state(0)
  let current = $state(1)
  let zoom = $state(100)
  let failed = $state(false)
  let width = $state(0)
  let ratio = $state(1)
  let base = $state(0)
  let scale = $derived(base ? Math.max(1, width) / base * zoom / 100 : 1)
  let visible = new Set<number>()
  let observer: IntersectionObserver
  let pdf: PDFDocumentProxy
  let engine: typeof import('pdfjs-dist')
  let started = 0
  let first = true
  let frame = 0
  let previous = 0
  let samples = 0
  let pendingPage = 1
  let lastScale = 0
  const cache = new BitmapCache()
  const pages = new Map<number, HTMLElement>()
  const renders = new Map<number, AbortController>()

  function jump(n: number) {
    const target = pages.get(Math.max(1, Math.min(count, Math.round(n))))
    if (target) scroller.scrollTop = target.offsetTop
  }

  function scroll() {
    if (frame) return
    frame = requestAnimationFrame(time => {
      frame = 0
      if (previous && time - previous < 250) {
        if (++samples % 600 === 0) performance.clearMeasures('agrat:pdf-scroll-frame')
        performance.measure('agrat:pdf-scroll-frame', { start: previous, end: time })
      }
      previous = time
      // Binary search sized placeholders, even during scrollbar jumps.
      let lo = 1, hi = count
      while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2)
        const node = pages.get(mid)!
        if (node.offsetTop + node.offsetHeight < scroller.scrollTop + scroller.clientHeight / 3) lo = mid + 1
        else hi = mid
      }
      current = lo
    })
  }

  function discard(n: number) {
    renders.get(n)?.abort()
    renders.delete(n)
    pages.get(n)?.replaceChildren()
  }

  async function paint(n: number, factor: number) {
    const controller = new AbortController()
    renders.set(n, controller)
    const { signal } = controller
    const node = pages.get(n)!
    let task: RenderTask | undefined
    let layer: TextLayer | undefined
    signal.onabort = () => { task?.cancel(); layer?.cancel() }
    try {
      const page = await pdf.getPage(n)
      if (signal.aborted) return
      const viewport = page.getViewport({ scale: factor })
      node.style.aspectRatio = String(viewport.width / viewport.height)
      const dpr = density(viewport.width, viewport.height, devicePixelRatio)
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.floor(viewport.width * dpr))
      canvas.height = Math.max(1, Math.floor(viewport.height * dpr))
      const id = [n, canvas.width, canvas.height].join('/')
      const cached = cache.get(id)
      if (cached) canvas.getContext('2d')!.drawImage(cached, 0, 0)
      else {
        try {
          task = page.render({ canvas, viewport, transform: [dpr, 0, 0, dpr, 0, 0] })
          await task.promise
        } catch (error) {
          const native = (window as Window & {renderAndroidPdf?: (file: Blob, page: number, width: number) => Promise<string>}).renderAndroidPdf
          if (!native || signal.aborted) throw error
          const img = new Image()
          img.src = await native(await (await fetch(url, { signal })).blob(), n, canvas.width)
          await img.decode()
          canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
        }
        if (signal.aborted) return
        if (typeof createImageBitmap === 'function') {
          createImageBitmap(canvas).then(bitmap => {
            if (signal.aborted) bitmap.close()
            else cache.set(id, bitmap)
          }).catch(() => {}) // Caching is optional under memory pressure.
        }
      }
      node.replaceChildren(canvas)
      if (first) {
        performance.measure('agrat:pdf-first-page', { start: started })
        first = false
      }
      const text = document.createElement('div')
      text.className = 'textLayer'
      text.style.setProperty('--total-scale-factor', String(factor * page.userUnit))
      node.append(text)
      layer = new engine.TextLayer({ container: text, viewport, textContentSource: page.streamTextContent() })
      await layer.render()
      page.cleanup()
    } catch {
      if (!signal.aborted && !node.querySelector('canvas')) node.textContent = 'Page unavailable'
    }
  }

  function refresh() {
    const needed = new Set(visible)
    for (const n of visible) {
      if (n > 1) needed.add(n - 1)
      if (n < count) needed.add(n + 1)
    }
    for (const n of renders.keys()) if (!needed.has(n)) discard(n)
    for (const n of needed) if (!renders.has(n)) void paint(n, scale)
  }

  $effect(() => {
    const next = scale
    if (!count || !Number.isFinite(next) || next === lastScale) return
    if (!lastScale) { lastScale = next; return }
    const timer = setTimeout(() => {
      lastScale = next
      for (const n of renders.keys()) discard(n)
      refresh()
    }, 120)
    return () => clearTimeout(timer)
  })

  function register(node: HTMLElement, n: number) {
    pages.set(n, node)
    observer.observe(node)
    return () => { observer.unobserve(node); pages.delete(n) }
  }

  onMount(() => {
    started = performance.now()
    let disposed = false
    let task: ReturnType<typeof engine.getDocument> | undefined
    observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const n = Number((entry.target as HTMLElement).dataset.page)
        if (entry.isIntersecting) visible.add(n)
        else visible.delete(n)
      }
      refresh()
    }, { root: scroller })
    const navigate = (event: Event) => {
      const detail = (event as CustomEvent).detail
      if ((detail.id ?? detail.itemId) !== itemId) return
      pendingPage = detail.anchor?.page ?? detail.page ?? 1
      jump(pendingPage)
    }
    window.addEventListener('agrat:navigate', navigate)
    window.addEventListener('agrat:locate', navigate)
    async function open() {
      engine = await import('pdfjs-dist')
      if (disposed) return
      engine.GlobalWorkerOptions.workerSrc = worker
      task = engine.getDocument({
        url, disableStream: true, disableAutoFetch: true, rangeChunkSize: 65536,
        wasmUrl: '/pdfjs/wasm/', cMapUrl: '/pdfjs/cmaps/',
        standardFontDataUrl: '/pdfjs/standard_fonts/', iccUrl: '/pdfjs/iccs/',
      })
      pdf = await task.promise
      const viewport = (await pdf.getPage(1)).getViewport({ scale: 1 })
      if (disposed) return
      base = viewport.width
      ratio = base / viewport.height
      count = pdf.numPages
      await tick()
      if (!disposed) jump(pendingPage)
    }
    open().catch(() => { if (!disposed) failed = true })
    return () => {
      disposed = true
      window.removeEventListener('agrat:navigate', navigate)
      window.removeEventListener('agrat:locate', navigate)
      cancelAnimationFrame(frame)
      observer.disconnect()
      performance.clearMeasures('agrat:pdf-scroll-frame')
      cache.clear()
      void task?.destroy()
    }
  })

  async function resize(next: number) {
    const page = current
    zoom = next
    await tick()
    jump(page)
  }
</script>

<section class="reader" aria-label="PDF">
  {#if failed}
    <p role="alert">PDF unavailable</p>
  {:else if count}
    <nav aria-label="PDF navigation">
      <button aria-label="Previous page" disabled={current <= 1} onclick={() => jump(current - 1)}>‹</button>
      <input aria-label="Page" type="number" min="1" max={count} value={current} onchange={e => jump(e.currentTarget.valueAsNumber)} />
      <span>/ {count}</span>
      <button aria-label="Next page" disabled={current >= count} onclick={() => jump(current + 1)}>›</button>
      <button aria-label="Zoom out" disabled={zoom <= 50} onclick={() => resize(zoom - 25)}>−</button>
      <button aria-label="Fit width" onclick={() => resize(100)}>{zoom}%</button>
      <button aria-label="Zoom in" disabled={zoom >= 400} onclick={() => resize(zoom + 25)}>+</button>
    </nav>
  {/if}
  <div class="pages" bind:this={scroller} bind:clientWidth={width} onscroll={scroll}>
    {#each Array(count) as _, i}
      <div class="page" data-anchor-kind="pdf" data-page={i + 1} {@attach node => register(node, i + 1)}
        style:width={zoom + '%'} style:aspect-ratio={ratio}></div>
    {/each}
  </div>
</section>

<style>
  .pages { position: relative; flex: 1; overflow: auto; background: var(--canvas); scrollbar-gutter: stable; }
  .page { position: relative; background: var(--sheet); margin: 0 auto var(--s-4); }
  .page :global(canvas) { display: block; width: 100%; height: 100%; }
  .page :global(.textLayer) {
    position: absolute; inset: 0; line-height: 1; overflow: hidden; text-size-adjust: none;
    --min-font-size: 1;
    --text-scale-factor: calc(var(--total-scale-factor) * var(--min-font-size));
    --min-font-size-inv: calc(1 / var(--min-font-size));
  }
  .page :global(.textLayer span), .page :global(.textLayer br) {
    position: absolute; white-space: pre; color: transparent; transform-origin: 0 0; cursor: text;
    font-size: calc(var(--text-scale-factor) * var(--font-height));
    transform: rotate(var(--rotate, 0deg)) scaleX(var(--scale-x, 1)) scale(var(--min-font-size-inv));
  }
  .page :global(.textLayer .markedContent) { display: contents; }
</style>
