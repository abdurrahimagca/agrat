<!-- A button that asks for files. -->
<script lang="ts">
  let { onfiles }: { onfiles: (files: File[]) => void } = $props()

  let picker: HTMLInputElement

  function onchange() {
    onfiles([...(picker.files ?? [])])
    picker.value = '' // So picking the same file again counts as a change.
  }
</script>

<button class="btn" onclick={() => picker.click()}>Upload</button>
<input type="file" multiple hidden bind:this={picker} {onchange} />
