<script lang="ts">
  import { source } from './citations'
  import { cite } from '../../../citations'

  let { id }: { id: string } = $props()
  let data = $state<Awaited<ReturnType<typeof source>>>()

  async function refresh() {
    try {
      data = await source(id)
    } catch {
      data = undefined
    }
  }

  $effect(() => {
    refresh()
    window.addEventListener('agrat:saved', refresh)
    return () => window.removeEventListener('agrat:saved', refresh)
  })
</script>

{#if data?.backlinks.length}
  <aside aria-label="Cited by">
    <h3>Cited by</h3>
    {#each data.backlinks as link}
      <a href={cite(link.id, null, { kind: 'md', line: link.line ?? undefined })}>
        {link.name}{#if link.line != null}, line {link.line}{/if}
      </a>
    {/each}
  </aside>
{/if}

<style>
  aside { margin-block: var(--s-5); margin-left: auto; max-width: 30ch; display: grid; gap: var(--s-2); }
  a { color: inherit; }
</style>
