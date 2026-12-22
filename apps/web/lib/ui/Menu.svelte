<!--
  A button that opens a menu, built on Bits UI. It can hold choices (one is checked), actions, or both:

  <Menu label="Personal" {choices} chosen={id} onchoose={open} actions={[{ label: 'New space', icon: Plus, onselect: create }]} />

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
    actions = [],
  }: {
    label: string
    icon?: Component
    choices?: { value: string; label: string }[]
    chosen?: string
    onchoose?: (value: string) => void
    actions?: Action[]
  } = $props()
</script>

<DropdownMenu.Root>
  <DropdownMenu.Trigger>
    {#snippet child({ props })}
      {#if icon}
        <IconButton {...props} {icon} {label} />
      {:else}
        <button {...props} class="btn trigger">
          <span class="text">{label}</span>
          <ChevronDown />
        </button>
      {/if}
    {/snippet}
  </DropdownMenu.Trigger>

  <DropdownMenu.Portal>
    <DropdownMenu.Content align={icon ? 'end' : 'start'}>
      {#snippet child({ wrapperProps, props })}
        <div {...wrapperProps}>
          <div {...props} class="menu">
            <DropdownMenu.RadioGroup value={chosen} onValueChange={onchoose}>
              {#each choices as choice (choice.value)}
                <DropdownMenu.RadioItem value={choice.value} textValue={choice.label}>
                  {#snippet child({ props, checked })}
                    <div {...props} class="item">
                      <span class="text">{choice.label}</span>
                      {#if checked}
                        <Check />
                      {/if}
                    </div>
                  {/snippet}
                </DropdownMenu.RadioItem>
              {/each}
            </DropdownMenu.RadioGroup>

            {#if choices.length && actions.length}
              <hr />
            {/if}

            {#each actions as { label, icon: Icon, onselect, link } (label)}
              <DropdownMenu.Item onSelect={onselect}>
                {#snippet child({ props })}
                  <svelte:element this={link ? 'a' : 'div'} {...props} {...link} class="item action">
                    <Icon />
                    <span class="text">{label}</span>
                  </svelte:element>
                {/snippet}
              </DropdownMenu.Item>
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
    margin-left: calc(-1 * var(--s-3)); /* Lines the label up with the text around it. */
    padding: 0 var(--s-3);
    font-weight: var(--weight-semibold);
  }
  .menu {
    min-width: var(--comment-w);
    max-width: var(--sidebar-w);
    max-height: calc(var(--bits-dropdown-menu-content-available-height) - var(--s-2)); /* The margins. */
    margin: var(--s-1) 0;
    padding: var(--s-1);
    overflow-y: auto;
    background: var(--sheet);
    border: var(--border) solid var(--rule);
    border-radius: var(--radius);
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
    background: var(--panel);
  }
  .item:focus-visible {
    outline-offset: calc(-1 * var(--focus-w));
  }
  .text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  hr {
    margin: var(--s-1) 0;
    border: 0;
    border-top: var(--border) solid var(--rule);
  }
</style>
