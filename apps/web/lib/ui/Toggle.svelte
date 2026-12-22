<!-- Something that's on or off. -->
<script lang="ts">
  let { label, checked, onchange }: { label: string; checked: boolean; onchange: (checked: boolean) => void } = $props()
</script>

<label>
  {label}
  <input type="checkbox" {checked} onchange={(e) => onchange(e.currentTarget.checked)} />
</label>

<style>
  label {
    display: flex;
    justify-content: space-between;
    align-items: center;
    min-height: var(--control-h);
    cursor: pointer;
  }
  input {
    width: var(--s-5);
    height: var(--s-5);
    accent-color: var(--ink);
  }
</style>
