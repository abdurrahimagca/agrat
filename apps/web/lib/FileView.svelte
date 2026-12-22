<!-- Opens a file or a note in the viewer for its format. A file no viewer can open just shows its name and can be downloaded. -->
<script lang="ts">
  import type { Item } from './api'
  import { BOOKS, IMAGES, PDF, TEXTS } from './formats'
  import Frame from './viewers/Frame.svelte'
  import ImageViewer from './viewers/ImageViewer.svelte'
  import PageViewer from './viewers/PageViewer.svelte'

  let { file }: { file: Item } = $props()

  const format = $derived(file.format ?? '')
</script>

{#key file.id}
  {#if BOOKS.includes(format)}
    <!-- Loaded when it's first needed, because it's bigger than the rest of the app. -->
    {#await import('./reader/Reader.svelte') then { default: Reader }}
      <Reader {file} />
    {/await}
  {:else if format === PDF}
    {#await import('./pdf/PdfViewer.svelte') then { default: PdfViewer }}
      <PdfViewer {file} />
    {/await}
  {:else if TEXTS.includes(format)}
    {#await import('./editor/TextView.svelte') then { default: TextView }}
      <TextView {file} />
    {/await}
  {:else if format === 'html'}
    <PageViewer {file} />
  {:else if IMAGES.includes(format)}
    <ImageViewer {file} />
  {:else}
    <Frame {file} />
  {/if}
{/key}
