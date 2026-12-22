<!-- Runs an HTML file as a page of its own. It can use scripts, but it can't reach the app or your account. -->
<script lang="ts">
  import ExternalLink from '@lucide/svelte/icons/external-link'
  import Maximize from '@lucide/svelte/icons/maximize'
  import Minimize from '@lucide/svelte/icons/minimize'
  import { api, type Item } from '../api'
  import { press } from '../reader/input'
  import IconButton from '../ui/IconButton.svelte'
  import { Controls } from './controls.svelte'
  import Frame from './Frame.svelte'

  let { file }: { file: Item } = $props()

  const url = $derived(api.items[':itemId'].page.$url({ param: { itemId: file.id } }).href)
  const newTab = $derived({ label: 'Open in a new tab', icon: ExternalLink, link: { href: url, target: '_blank' as const } })
  const controls = new Controls()
</script>

<svelte:window onkeydown={(e) => press(e, { Escape: controls.back })} />

<Frame
  {file}
  {controls}
  views={controls.focused ? [] : [{ label: 'Focus', icon: Maximize, onselect: controls.toggleFocus }]}
  actions={[newTab]}
>
  <div class="page">
    <!-- The server sends the same sandbox, for when the page is opened in its own tab. -->
    <iframe
      title={file.name}
      src={url}
      sandbox="allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-downloads allow-pointer-lock"
      allow="fullscreen"
    ></iframe>
    <!-- Always in view, because the page gets every tap and key, Escape too. -->
    {#if controls.focused}
      {#if controls.atTop}
        <!-- Notices the pointer coming back from the header. The page wouldn't tell. -->
        <div class="shield" role="presentation" onpointermove={() => (controls.atTop = false)}></div>
      {/if}
      <span><IconButton icon={Minimize} label="Leave focus" onclick={controls.toggleFocus} /></span>
    {/if}
  </div>
</Frame>

<style>
  .page {
    position: relative;
  }
  .shield {
    position: absolute;
    inset: 0;
  }
  iframe {
    display: block;
    width: 100%;
    height: 100%;
    border: 0;
    background: white; /* What a page without a background expects to be on. */
  }
  span {
    position: absolute;
    top: var(--s-2);
    right: var(--s-2);
    background: var(--sheet);
    border: var(--border) solid var(--rule);
    border-radius: var(--radius);
  }
</style>
