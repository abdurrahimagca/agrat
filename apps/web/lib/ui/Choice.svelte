<!-- A few options side by side, one of them chosen. -->
<script lang="ts" generics="Value extends string | number">
  let {
    label,
    options,
    value,
    onchange,
  }: {
    label: string
    options: { value: Value; label: string }[]
    value: Value
    onchange: (value: Value) => void
  } = $props()

  const name = $props.id()
</script>

<fieldset>
  <legend>{label}</legend>
  {#each options as option (option.value)}
    <label class="btn">
      <input type="radio" {name} checked={option.value === value} onchange={() => onchange(option.value)} />
      {option.label}
    </label>
  {/each}
</fieldset>

<style>
  fieldset {
    display: flex;
    flex-wrap: wrap;
    border: 0;
  }
  legend {
    margin-bottom: var(--s-1);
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
