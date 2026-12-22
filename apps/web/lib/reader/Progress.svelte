<!-- The line below a document: the chapter, how far along it is, and a slider to go somewhere else. -->
<script lang="ts">
  import type { Snippet } from 'svelte'

  let {
    label,
    value,
    text,
    onseek,
    children,
  }: {
    label: string
    /** From 0 to 1. */
    value: number
    text: string
    onseek: (value: number) => void
    /** Buttons at the end. */
    children?: Snippet
  } = $props()
</script>

<div>
  <span class="meta label">{label}</span>
  <input
    type="range"
    aria-label="Progress"
    min="0"
    max="1"
    step="0.001"
    {value}
    onchange={(e) => onseek(e.currentTarget.valueAsNumber)}
  />
  <span class="end">
    <span class="meta">{text}</span>
    {@render children?.()}
  </span>
</div>

<style>
  div {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 2fr) minmax(0, 1fr);
    align-items: center;
    gap: var(--s-4);
    min-height: var(--control-h);
  }
  .label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .end {
    display: flex;
    justify-content: end;
    align-items: center;
    white-space: nowrap;
  }
  input {
    accent-color: var(--ink);
  }
</style>
