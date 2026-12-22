<!-- Runs an HTML file as a page of its own. It can use scripts, but it can't reach the app or your account. -->
<script lang="ts">
  import { api, type Item } from '../api'
  import Frame from './Frame.svelte'

  let { file }: { file: Item } = $props()

  const url = $derived(api.items[':itemId'].page.$url({ param: { itemId: file.id } }).href)
  let focused = $state(false)
</script>

<!-- Where there's no real full screen, such as on iPhones, the controls stay so there's a way back. -->
<Frame {file} bind:focused controls={!document.fullscreenEnabled}>
  {#snippet tools()}
    <button class="btn" aria-pressed={focused} onclick={() => (focused = !focused)}>Full screen</button>
    <a class="btn" href={url} target="_blank" rel="noopener">New tab</a>
  {/snippet}
  <!-- The server sends the same sandbox, for when the page is opened in its own tab. -->
  <iframe
    title={file.name}
    src={url}
    sandbox="allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-downloads allow-pointer-lock"
    allow="fullscreen"
  ></iframe>
</Frame>

<style>
  iframe {
    width: 100%;
    height: 100%;
    border: 0;
    background: white; /* What a page without a background expects to be on. */
  }
</style>
