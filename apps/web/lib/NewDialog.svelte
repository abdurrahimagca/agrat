<!-- Makes a note or a folder, or uploads files. First where it goes, then what it is, then its name. -->
<script lang="ts">
  import FolderPlus from '@lucide/svelte/icons/folder-plus'
  import SquarePen from '@lucide/svelte/icons/square-pen'
  import Upload from '@lucide/svelte/icons/upload'
  import { Dialog } from 'bits-ui'
  import type { Destination, Item, NewItem } from './api'
  import { placesIn } from './library'

  type Place = Pick<Destination, 'area' | 'parent_id'>

  let {
    items,
    at,
    oncreate,
    onupload,
    onclose,
  }: {
    items: Item[]
    /** The place that's chosen at first. */
    at: Place
    oncreate: (kind: NewItem['kind'], name: string, to: Place) => Promise<void>
    onupload: (files: File[], to: Place) => void
    onclose: () => void
  } = $props()

  const places = $derived(placesIn(items))
  const keyOf = (place: Place) => place.parent_id ?? place.area

  // svelte-ignore state_referenced_locally
  let chosen = $state(keyOf(at))
  let kind = $state<NewItem['kind'] | null>(null)
  let name = $state('')
  let saving = $state(false)
  let failed = $state(false)
  let picker = $state() as HTMLInputElement

  const place = $derived(places.find((p) => keyOf(p) === chosen) ?? places[0]!)
  const nameLabel = $derived(kind === 'folder' ? 'Folder name' : 'Note name')

  async function create(e: SubmitEvent) {
    e.preventDefault()
    if (!kind || !name.trim() || saving) return
    saving = true
    failed = false
    try {
      await oncreate(kind, name.trim(), place)
      onclose()
    } catch {
      failed = true // It stays open, so the name isn't lost.
    }
    saving = false
  }

  function onpick() {
    onupload([...(picker.files ?? [])], place)
    onclose()
  }

  const focus = (element: HTMLElement) => element.focus()
</script>

<Dialog.Root open onOpenChange={(open) => open || onclose()}>
  <Dialog.Portal>
    <Dialog.Overlay>
      {#snippet child({ props })}<div {...props} class="scrim"></div>{/snippet}
    </Dialog.Overlay>
    <Dialog.Content aria-label="New" onOpenAutoFocus={(e) => e.preventDefault()}>
      {#snippet child({ props })}
        <div {...props} class="new">
          <div class="place">
            <select aria-label="Location" bind:value={chosen}>
              {#each places as place (keyOf(place))}
                <option value={keyOf(place)}>{place.path}</option>
              {/each}
            </select>
          </div>

          {#if kind}
            <form onsubmit={create}>
              <input class="field" aria-label={nameLabel} placeholder={nameLabel} maxlength="200" bind:value={name} {@attach focus} />
              <button class="btn main">Create</button>
              {#if failed}<p role="alert">Couldn't save</p>{/if}
            </form>
          {:else}
            <div class="tiles">
              <button onclick={() => (kind = 'note')} {@attach focus}><SquarePen />Note</button>
              <button onclick={() => (kind = 'folder')}><FolderPlus />Folder</button>
              <button onclick={() => picker.click()}><Upload />Upload</button>
              <input type="file" multiple hidden bind:this={picker} onchange={onpick} />
            </div>
          {/if}
        </div>
      {/snippet}
    </Dialog.Content>
  </Dialog.Portal>
</Dialog.Root>

<style>
  .scrim {
    position: fixed;
    inset: 0;
    z-index: 2;
    background: var(--scrim);
  }
  /* Not .dialog, because pdf.js has styles for that on the whole page. */
  .new {
    position: fixed;
    inset: 18% var(--s-4) auto;
    z-index: 2;
    max-width: var(--dialog-w);
    margin-inline: auto;
    background: var(--sheet);
    border: var(--border) solid var(--edge);
    border-radius: var(--radius);
  }
  .place {
    padding: var(--s-2);
    border-bottom: var(--border) solid var(--rule);
  }
  select {
    width: 100%;
  }
  .tiles {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--s-2);
    padding: var(--s-2);
  }
  .tiles button {
    display: grid;
    place-content: center;
    justify-items: center;
    gap: var(--s-3);
    height: var(--tile-h-large);
    border: 0;
    border-radius: var(--radius);
    background: none;
    cursor: pointer;
  }
  .tiles button:hover {
    background: var(--hover);
  }
  .tiles button:focus {
    background: var(--active);
    outline: var(--border) solid var(--ink-3);
    outline-offset: calc(-1 * var(--border));
  }
  .tiles :global(svg) {
    width: var(--s-5);
    height: var(--s-5);
  }
  form {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-2);
    padding: var(--s-4);
  }
  .field {
    flex: 1;
    min-width: 0;
    border-color: var(--edge);
    background: var(--panel);
  }
  p {
    width: 100%;
  }
</style>
