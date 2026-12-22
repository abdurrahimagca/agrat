<!-- A few options with a picture each, one of them chosen. -->
<script lang="ts" generics="Value extends string">
  let {
    label,
    options,
    value,
    onchange,
  }: {
    label: string
    /** The picture is the path of a line drawing, 28 by 28. */
    options: readonly { value: Value; label: string; picture: string }[]
    value: Value
    onchange: (value: Value) => void
  } = $props()

  const name = $props.id()
</script>

<div role="radiogroup" aria-label={label}>
  {#each options as option (option.value)}
    <label>
      <input type="radio" {name} checked={option.value === value} onchange={() => onchange(option.value)} />
      <svg viewBox="0 0 28 28" aria-hidden="true"><path d={option.picture} /></svg>
      {option.label}
    </label>
  {/each}
</div>

<style>
  div {
    display: grid;
    grid-auto-columns: minmax(0, 1fr);
    grid-auto-flow: column;
    gap: var(--s-1);
  }
  label {
    position: relative; /* Keeps the hidden input inside the tile. */
    display: grid;
    place-content: center;
    justify-items: center;
    gap: var(--s-2);
    height: var(--tile-h);
    border-radius: var(--radius);
    line-height: var(--leading-snug);
    cursor: pointer;
  }
  label:hover {
    background: var(--hover);
  }
  label:has(:checked) {
    background: var(--ink);
    color: var(--on-ink);
  }
  label:has(:focus-visible) {
    outline: var(--focus-w) solid var(--focus);
    outline-offset: var(--focus-w);
  }
  input {
    position: absolute;
    opacity: 0;
  }
  svg {
    height: var(--text-h3);
    fill: none;
    stroke: currentColor;
    stroke-width: 1.5;
  }
</style>
