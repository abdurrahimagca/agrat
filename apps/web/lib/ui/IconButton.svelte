<!-- A button that shows only an icon. Its label appears when it's hovered or focused, and is what screen readers say. -->
<script lang="ts">
  import { mergeProps, Tooltip } from 'bits-ui'
  import type { Component } from 'svelte'
  import type { HTMLButtonAttributes } from 'svelte/elements'

  let {
    icon: Icon,
    label,
    pressed,
    ...rest
  }: HTMLButtonAttributes & {
    icon: Component
    label: string
    /** For a button that turns something on and off. */
    pressed?: boolean
  } = $props()
</script>

<Tooltip.Provider delayDuration={400}>
  <Tooltip.Root>
    <Tooltip.Trigger id={rest.id ?? undefined}>
      {#snippet child({ props })}
        <button {...mergeProps(rest, props)} class="btn" aria-label={label} aria-pressed={pressed}><Icon /></button>
      {/snippet}
    </Tooltip.Trigger>
    <Tooltip.Portal>
      <Tooltip.Content>
        {#snippet child({ wrapperProps, props })}
          <div {...wrapperProps}><div {...props} class="tooltip">{label}</div></div>
        {/snippet}
      </Tooltip.Content>
    </Tooltip.Portal>
  </Tooltip.Root>
</Tooltip.Provider>

<style>
  button {
    justify-content: center;
    width: var(--control-h);
    padding: 0;
  }
  /* Its menu is open. */
  button[aria-expanded='true'] {
    background: var(--ink);
    color: var(--on-ink);
  }
  .tooltip {
    margin: var(--s-1);
    padding: var(--s-1) var(--s-2);
    font-size: var(--text-meta);
    background: var(--ink);
    color: var(--on-ink);
    border-radius: var(--radius);
  }
</style>
