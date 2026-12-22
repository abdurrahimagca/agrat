<!--
  A button that opens a menu, built on Bits UI. It can hold choices (one is checked), actions, or both:

  <Menu label="Personal" {choices} chosen={id} onchoose={open} actions={[{ label: 'New space', onselect: create }]} />
-->
<script lang="ts">
  import { DropdownMenu } from 'bits-ui'

  let {
    label,
    choices = [],
    chosen,
    onchoose,
    actions = [],
  }: {
    label: string
    choices?: { value: string; label: string }[]
    chosen?: string
    onchoose?: (value: string) => void
    actions?: { label: string; onselect: () => void }[]
  } = $props()
</script>

<DropdownMenu.Root>
  <DropdownMenu.Trigger>
    {#snippet child({ props })}
      <button {...props} class="btn trigger">
        <span class="text">{label}</span>
        <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5" /></svg>
      </button>
    {/snippet}
  </DropdownMenu.Trigger>

  <DropdownMenu.Portal>
    <DropdownMenu.Content align="start">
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
                        <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                      {/if}
                    </div>
                  {/snippet}
                </DropdownMenu.RadioItem>
              {/each}
            </DropdownMenu.RadioGroup>

            {#if choices.length && actions.length}
              <hr />
            {/if}

            {#each actions as action (action.label)}
              <DropdownMenu.Item onSelect={action.onselect}>
                {#snippet child({ props })}
                  <div {...props} class="item">{action.label}</div>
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
  .trigger .icon {
    color: var(--ink-3);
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
  .icon {
    flex: none;
    width: var(--s-4);
    height: var(--s-4);
    fill: none;
    stroke: currentColor;
    stroke-width: 1.5;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  hr {
    margin: var(--s-1) 0;
    border: 0;
    border-top: var(--border) solid var(--rule);
  }
</style>
