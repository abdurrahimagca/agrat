<!-- Groups of controls behind a row of icons, one group open at a time. Built on Bits UI. -->
<script lang="ts" generics="Name extends string">
  import { Tabs } from 'bits-ui'
  import type { Component, Snippet } from 'svelte'
  import IconButton from './IconButton.svelte'

  let {
    tabs,
    children,
    actions,
  }: {
    tabs: { name: Name; icon: Component }[]
    /** Draws the group with the given name. */
    children: Snippet<[Name]>
    /** Buttons at the end of the row. */
    actions?: Snippet
  } = $props()

  // svelte-ignore state_referenced_locally
  let open = $state<string>(tabs[0]!.name)
</script>

<Tabs.Root bind:value={open}>
  <div class="row">
    <Tabs.List>
      {#snippet child({ props })}
        <div {...props} class="list">
          {#each tabs as { name, icon } (name)}
            <Tabs.Trigger value={name}>
              {#snippet child({ props })}
                <IconButton {...props} {icon} label={name} />
              {/snippet}
            </Tabs.Trigger>
          {/each}
        </div>
      {/snippet}
    </Tabs.List>
    {@render actions?.()}
  </div>
  {#each tabs as { name } (name)}
    <Tabs.Content value={name}>
      {#if name === open}
        <div class="group">
          <h3>{name}</h3>
          {@render children(name)}
        </div>
      {/if}
    </Tabs.Content>
  {/each}
</Tabs.Root>

<style>
  .row {
    display: flex;
    justify-content: space-between;
  }
  .list {
    display: flex;
  }
  .list :global([aria-selected='true']) {
    background: var(--ink);
    color: var(--on-ink);
  }
  .group {
    display: grid;
    gap: var(--s-2);
    padding-top: var(--s-4);
  }
</style>
