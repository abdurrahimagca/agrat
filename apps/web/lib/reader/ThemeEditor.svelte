<!-- Changes one of your own themes. The document shows every change right away. -->
<script lang="ts">
  import type { Theme } from '../api'
  import { IMAGES } from '../formats'
  import { getItems } from '../library'
  import Menu from '../ui/Menu.svelte'

  let { theme, onchange, ondelete }: { theme: Theme; onchange: (theme: Theme) => void; ondelete: () => void } = $props()

  const NONE = 'none'
  const items = getItems()
  const images = $derived(items().filter((item) => IMAGES.includes(item.format ?? '')))
  const choices = $derived([
    { value: NONE, label: 'No picture' },
    ...images.map(({ id, name }) => ({ value: id, label: name })),
  ])
  const picture = $derived(choices.find((c) => c.value === theme.image_id)?.label ?? 'No picture')

  const colors = [
    { key: 'background', label: 'Background' },
    { key: 'text', label: 'Text' },
    { key: 'link', label: 'Links' },
  ] as const

  function rename(name: string) {
    if (name.trim()) onchange({ ...theme, name: name.trim() })
  }
</script>

<div>
  <input
    class="field"
    aria-label="Theme name"
    maxlength="40"
    value={theme.name}
    onchange={(e) => rename(e.currentTarget.value)}
  />
  {#each colors as { key, label } (key)}
    <label>
      {label}
      <input type="color" value={theme[key]} oninput={(e) => onchange({ ...theme, [key]: e.currentTarget.value })} />
    </label>
  {/each}
  <Menu
    label={picture}
    {choices}
    chosen={theme.image_id ?? NONE}
    onchoose={(id) => onchange({ ...theme, image_id: id === NONE ? null : id })}
  />
  <button class="btn outline" onclick={ondelete}>Delete theme</button>
</div>

<style>
  div {
    display: grid;
    justify-items: start;
    gap: var(--s-2);
  }
  label {
    display: flex;
    justify-content: space-between;
    align-items: center;
    width: 100%;
    min-height: var(--control-h);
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
