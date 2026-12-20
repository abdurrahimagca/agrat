<script lang="ts">
  let { label }: { label: string } = $props()
</script>

<svg
  role="img"
  aria-label={label}
  width="36"
  height="30"
  viewBox="0 0 36 30"
  fill="none"
  stroke="currentColor"
>
  <path d="M5 8h26v16H5z" stroke-dasharray="3 3" />
  <path d="M14 16h8" />
</svg>

<style>
  svg {
    display: block;
    opacity: 0.4;
    margin: var(--s-2) auto;
  }
</style>
