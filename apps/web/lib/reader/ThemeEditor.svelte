<!-- Changes one of your own themes. The document shows every change right away. -->
<script lang="ts">
  import Trash from '@lucide/svelte/icons/trash'
  import type { Theme } from '../api'
  import { IMAGES } from '../formats'
  import { getItems } from '../library'
  import IconButton from '../ui/IconButton.svelte'
  import Menu from '../ui/Menu.svelte'

  let { theme, onchange, ondelete }: { theme: Theme; onchange: (theme: Theme) => void; ondelete: () => void } = $props()

  const NONE = 'none'
  const items = getItems()
  const images = $derived(items().filter((item) => IMAGES.includes(item.format ?? '')))
  const choices = $derived([
    { value: NONE, label: 'None' },
    ...images.map(({ id, name }) => ({ value: id, label: name })),
  ])
  const picture = $derived(choices.find((c) => c.value === theme.image_id)?.label ?? 'None')

  const colors = [
    { key: 'background', label: 'Background' },
    { key: 'text', label: 'Text' },
    { key: 'link', label: 'Links' },
  ] as const

  function rename(name: string) {
    if (name.trim()) onchange({ ...theme, name: name.trim() })
  }
</script>

<div class="editor">
  <div class="row">
    <input
      class="field"
      aria-label="Theme name"
      maxlength="40"
      value={theme.name}
      onchange={(e) => rename(e.currentTarget.value)}
    />
    <IconButton icon={Trash} label="Delete theme" onclick={ondelete} />
  </div>
  {#each colors as { key, label } (key)}
    <label class="row">
      {label}
      <input type="color" value={theme[key]} oninput={(e) => onchange({ ...theme, [key]: e.currentTarget.value })} />
    </label>
  {/each}
  <div class="row">
    Picture
    <Menu
      label={picture}
      {choices}
      chosen={theme.image_id ?? NONE}
      onchoose={(id) => onchange({ ...theme, image_id: id === NONE ? null : id })}
    />
  </div>
</div>

<style>
  .editor {
    display: grid;
    gap: var(--s-2);
    padding-top: var(--s-4);
  }
  .row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: var(--s-2);
    min-width: 0;
  }
  input[type='color'] {
    width: var(--s-9);
    height: var(--control-h);
    padding: var(--s-1);
    border: var(--border) solid var(--rule);
    border-radius: var(--radius);
    background: none;
    cursor: pointer;
  }
</style>
