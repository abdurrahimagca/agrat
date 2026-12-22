<!-- One of many options, on the same line as its label. It uses the browser's own list, which also works well on phones. -->
<script lang="ts">
  let {
    label,
    options,
    value,
    onchange,
  }: {
    label: string
    options: { value: string; label: string }[]
    value: string
    onchange: (value: string) => void
  } = $props()
</script>

<label>
  {label}
  <select {value} onchange={(e) => onchange(e.currentTarget.value)}>
    {#each options as option (option.value)}
      <option value={option.value}>{option.label}</option>
    {/each}
  </select>
</label>

<style>
  label {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: var(--s-3);
  }
</style>
