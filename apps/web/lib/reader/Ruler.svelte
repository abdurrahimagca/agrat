<!-- Dims everything except a few lines around the pointer, to keep your place while reading. -->
<script lang="ts">
  let { y, height }: { y: number; height: number } = $props()
</script>

<div class="ruler" style:top="{y - height / 2}px" style:height="{height}px"></div>

<style>
  .ruler {
    position: absolute;
    inset-inline: 0;
    z-index: 1; /* Above the book. */
    pointer-events: none;
    /* A shadow this big covers the rest of the page, and the page cuts it off at its edges. */
    box-shadow: 0 0 0 100vmax var(--dim);
  }
</style>
