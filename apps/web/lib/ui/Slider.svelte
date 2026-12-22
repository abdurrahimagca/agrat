<!-- A number on a scale: its label, the scale and its current value, on one line. -->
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
  <input type="range" {min} {max} {step} {value} oninput={(e) => onchange(e.currentTarget.valueAsNumber)} />
  <span class="meta">{format(value)}</span>
</label>

<style>
  label {
    display: grid;
    grid-template-columns: 5fr 5fr 2fr;
    align-items: center;
    gap: var(--s-2);
  }
  input {
    width: 100%;
    height: var(--control-h);
    accent-color: var(--brand);
    cursor: pointer;
  }
  .meta {
    text-align: right;
    white-space: nowrap;
  }
</style>
