<!-- A few options side by side, one of them chosen. -->
<script lang="ts" generics="Value extends string | number">
  let {
    label,
    options,
    value,
    onchange,
  }: {
    label: string
    options: readonly { value: Value; label: string }[]
    /** Null if none of them is chosen. */
    value: Value | null
    onchange: (value: Value) => void
  } = $props()

  const name = $props.id()
</script>

<div role="radiogroup" aria-labelledby={name}>
  <span id={name}>{label}</span>
  {#each options as option (option.value)}
    <label class="btn">
      <input type="radio" {name} checked={option.value === value} onchange={() => onchange(option.value)} />
      {option.label}
    </label>
  {/each}
</div>

<style>
  div {
    display: flex;
    align-items: center;
  }
  span {
    margin-right: auto;
  }
  label {
    position: relative; /* Keeps the hidden input inside the button. */
  }
  input {
    position: absolute;
    opacity: 0;
  }
  label:has(:checked) {
    background: var(--ink);
    color: var(--on-ink);
  }
  label:has(:focus-visible) {
    outline: var(--focus-w) solid var(--focus);
    outline-offset: var(--focus-w);
  }
</style>
