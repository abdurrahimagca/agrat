<!--
  A button that opens a menu, built on Bits UI. It can hold choices (one is checked), groups of actions, or both:

  <Menu label="Personal" {choices} chosen={id} onchoose={open} groups={[[{ label: 'New space', icon: Plus, onselect: create }]]} />

  With an icon, the button shows that instead of its label.
-->
<script module lang="ts">
  import type { Component } from 'svelte'

  export type Action = {
    label: string
    icon: Component
    onselect?: () => void
    /** Makes it a link instead. */
    link?: { href: string; download?: string; target?: '_blank' }
  }
</script>

<script lang="ts">
  import Check from '@lucide/svelte/icons/check'
  import ChevronDown from '@lucide/svelte/icons/chevron-down'
  import { DropdownMenu } from 'bits-ui'
  import IconButton from './IconButton.svelte'

  let {
    label,
    icon,
    choices = [],
    chosen,
    onchoose,
    groups = [],
    open = $bindable(false),
    onCloseAutoFocus,
  }: {
    label: string
    icon?: Component
    choices?: { value: string; label: string }[]
    chosen?: string
    onchoose?: (value: string) => void
    /** Actions, with a rule between the groups. */
    groups?: Action[][]
    open?: boolean
    /** The button gets the focus back when the menu closes, unless this prevents it. */
    onCloseAutoFocus?: (e: Event) => void
  } = $props()
</script>

<DropdownMenu.Root bind:open>
  <DropdownMenu.Trigger>
    {#snippet child({ props })}
      {#if icon}
        <IconButton {...props} {icon} {label} />
      {:else}
        <button {...props} class="btn trigger">
          <span class="cut">{label}</span>
          <ChevronDown />
        </button>
      {/if}
    {/snippet}
  </DropdownMenu.Trigger>

  <DropdownMenu.Portal>
    <DropdownMenu.Content align={icon ? 'end' : 'start'} {onCloseAutoFocus}>
      {#snippet child({ wrapperProps, props })}
        <div {...wrapperProps}>
          <div {...props} class={['menu', { below: icon }]}>
            <DropdownMenu.RadioGroup value={chosen} onValueChange={onchoose}>
              {#each choices as choice (choice.value)}
                <DropdownMenu.RadioItem value={choice.value} textValue={choice.label}>
                  {#snippet child({ props, checked })}
                    <div {...props} class="item">
                      <span class="cut">{choice.label}</span>
                      {#if checked}
                        <Check />
                      {/if}
                    </div>
                  {/snippet}
                </DropdownMenu.RadioItem>
              {/each}
            </DropdownMenu.RadioGroup>

            {#each groups.filter((group) => group.length) as group, i (i)}
              {#if i || choices.length}<hr />{/if}
              {#each group as { label, icon: Icon, onselect, link } (label)}
                <DropdownMenu.Item onSelect={onselect}>
                  {#snippet child({ props })}
                    <svelte:element this={link ? 'a' : 'div'} {...props} {...link} class="item action">
                      <Icon />
                      <span class="cut">{label}</span>
                    </svelte:element>
                  {/snippet}
                </DropdownMenu.Item>
              {/each}
            {/each}
          </div>
        </div>
      {/snippet}
    </DropdownMenu.Content>
  </DropdownMenu.Portal>
</DropdownMenu.Root>

<style>
  .trigger {
    display: inline-flex;
    align-items: center;
    gap: var(--s-2);
    max-width: 100%;
    padding: 0 var(--s-3);
    font-weight: var(--weight-semibold);
  }
  .menu {
    min-width: var(--menu-w);
    max-width: var(--panel-w);
    max-height: calc(var(--bits-dropdown-menu-content-available-height) - var(--s-2)); /* The margins. */
    margin: var(--s-1) 0;
    padding: var(--s-1);
    overflow-y: auto;
    background: var(--sheet);
    border: var(--border) solid var(--rule);
    border-radius: var(--radius);
  }
  /* From the header, it opens where the panels do. */
  .below {
    margin: var(--s-4) 0;
  }
  .item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--s-2);
    min-height: var(--control-h);
    padding: 0 var(--s-3);
    border-radius: var(--radius);
    cursor: pointer;
  }
  .action {
    justify-content: start;
    color: inherit;
    text-decoration: none;
  }
  .item[data-highlighted] {
    background: var(--hover);
  }
  .item:focus-visible {
    outline-offset: calc(-1 * var(--focus-w));
  }
  hr {
    margin: var(--s-1) 0;
    border: 0;
    border-top: var(--border) solid var(--rule);
  }
</style>
