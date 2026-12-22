<!-- An opened file: its name, a download link and, for formats we can show, its contents. -->
<script lang="ts">
  import { contentUrl, type Item } from './api'
  import ImageViewer from './viewers/ImageViewer.svelte'

  const IMAGES = ['png', 'jpg', 'gif', 'webp', 'avif', 'svg']

  let { file }: { file: Item } = $props()

  const url = $derived(contentUrl(file.id))
</script>

<article>
  <header>
    <h2>{file.name}</h2>
    <a class="btn outline" href={url} download={file.name}>Download</a>
  </header>

  {#key url}
    {#if IMAGES.includes(file.format ?? '')}
      <ImageViewer src={url} name={file.name} />
    {/if}
  {/key}
</article>

<style>
  article {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    gap: var(--s-5);
    height: 100%;
  }
  header {
    display: flex;
    justify-content: space-between;
    align-items: start;
    gap: var(--s-5);
  }
  h2 {
    min-width: 0;
    overflow-wrap: anywhere;
  }
</style>
