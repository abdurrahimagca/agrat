<!-- A number on a scale, with its current value written beside the label. -->
<script lang="ts">
  let {
    label,
    value,
    min,
    max,
    step,
    format = String,
    onchange,
  }: {
    label: string
    value: number
    min: number
    max: number
    step: number
    format?: (value: number) => string
    onchange: (value: number) => void
  } = $props()
</script>

<label>
  <span>{label}</span>
  <span class="meta">{format(value)}</span>
  <input type="range" {min} {max} {step} {value} oninput={(e) => onchange(e.currentTarget.valueAsNumber)} />
</label>

<style>
  label {
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: baseline;
  }
  input {
    grid-column: 1 / -1;
    width: 100%;
    height: var(--control-h);
    accent-color: var(--ink);
    cursor: pointer;
  }
</style>
