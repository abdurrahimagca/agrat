<!-- Runs an HTML file as a page of its own. It can use scripts, but it can't reach the app or your account. -->
<script lang="ts">
  import ExternalLink from '@lucide/svelte/icons/external-link'
  import Maximize from '@lucide/svelte/icons/maximize'
  import { api, type Item } from '../api'
  import IconButton from '../ui/IconButton.svelte'
  import Frame from './Frame.svelte'

  let { file }: { file: Item } = $props()

  const url = $derived(api.items[':itemId'].page.$url({ param: { itemId: file.id } }).href)
  const newTab = $derived({ label: 'Open in a new tab', icon: ExternalLink, link: { href: url, target: '_blank' as const } })
  let focused = $state(false)
</script>

<!-- Where there's no real full screen, such as on iPhones, the controls stay so there's a way back. -->
<Frame {file} actions={[newTab]} bind:focused controls={!document.fullscreenEnabled}>
  {#snippet tools()}
    <IconButton icon={Maximize} label="Full screen" pressed={focused} onclick={() => (focused = !focused)} />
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
