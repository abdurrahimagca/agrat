<!-- What the floating bar holds: a slider to go somewhere else, how far along the document is, and a few buttons. -->
<script lang="ts">
  import type { Snippet } from 'svelte'

  let {
    label,
    value,
    min = 0,
    max = 1,
    step = 0.001,
    text,
    onseek,
    children,
  }: {
    /** What the slider moves through. */
    label: string
    value: number
    min?: number
    max?: number
    step?: number
    text: string
    onseek: (value: number) => void
    /** Buttons at the end. */
    children?: Snippet
  } = $props()
</script>

<div>
  <input
    type="range"
    aria-label={label}
    aria-valuetext={text}
    {min}
    {max}
    {step}
    {value}
    onchange={(e) => onseek(e.currentTarget.valueAsNumber)}
  />
  <span class="meta">{text}</span>
  {@render children?.()}
</div>

<style>
  div {
    display: flex;
    align-items: center;
    width: var(--bar-w);
    min-width: 0; /* Shrinks with the bar on small screens. */
    padding-left: var(--s-3);
  }
  input {
    flex: 1;
    min-width: 0;
    height: var(--control-h);
    accent-color: var(--brand);
    cursor: pointer;
  }
  .meta {
    min-width: var(--s-9);
    padding: 0 var(--s-2) 0 var(--s-3);
    text-align: right;
    white-space: nowrap;
    color: var(--ink-2);
  }
</style>
