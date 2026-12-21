<script module lang="ts">
  // Keep unsent edits across in-app navigation, including failed requests.
  type Draft = { text: string; version_id: string | null; saved: string; error: string; writing?: Promise<void> }
  const drafts = new Map<string, Draft>()
</script>

<script lang="ts">
  import { cards, localCitation } from './citations'
  import { onMount } from 'svelte'
  import { marked } from 'marked'
  import DOMPurify from 'dompurify'

  let { id, version }: { id: string; version?: string } = $props()
  let draft = $state<Draft>()
  let failed = $state(false)
  let timer: ReturnType<typeof setTimeout>
  const preview = $derived(DOMPurify.sanitize(marked.parse(draft?.text ?? '', { async: false }), {
    ALLOWED_TAGS: ['p', 'br', 'strong', 'em', 'del', 'code', 'pre', 'blockquote', 'ul', 'ol', 'li',
      'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'a', 'table', 'thead', 'tbody', 'tr', 'th', 'td'],
    ALLOWED_ATTR: ['href', 'title'], ALLOW_DATA_ATTR: false,
  }))

  async function load() {
    failed = false
    const pending = !version && drafts.get(id)
    if (pending) {
      draft = pending
      return
    }
    try {
      const response = await fetch(`/api/items/${id}/note` + (version ? "?version=" + encodeURIComponent(version) : ""))
      if (!response.ok) throw new Error()
      const { text, version_id } = await response.json()
      draft = { text, saved: text, version_id, error: '' }
    } catch {
      failed = true
    }
  }

  async function write(key: string, d: Draft) {
    try {
      while (d.text !== d.saved) {
        const text = d.text
        const response = await fetch(`/api/items/${key}/note`, {
          method: 'PUT', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, version_id: d.version_id }),
        })
        if (!response.ok) {
          d.error = response.status === 409 ? 'Note changed elsewhere. Copy your edits before reloading.'
            : response.status === 413 ? 'Note exceeds 96 KiB.' : 'Couldn’t save'
          return
        }
        d.version_id = (await response.json()).version_id
        d.saved = text
        window.dispatchEvent(new Event('agrat:saved'))
      }
      drafts.delete(key)
    } catch {
      d.error = 'Couldn’t save'
    } finally {
      d.writing = undefined
    }
  }

  function flush() {
    clearTimeout(timer)
    if (version || !draft || draft.writing) return
    draft.error = ''
    if (draft.text === draft.saved) {
      drafts.delete(id)
      return
    }
    draft.writing = write(id, draft)
  }

  function edit(text: string) {
    if (!draft) return
    draft.text = text
    drafts.set(id, draft)
    clearTimeout(timer)
    timer = setTimeout(flush, 600)
  }

  function paste(e: ClipboardEvent & { currentTarget: HTMLTextAreaElement }) {
    const url = e.clipboardData?.getData('text/plain').trim()
    if (!url || version || !localCitation(url) || /[<>\s]/.test(url)) return
    e.preventDefault()
    const input = e.currentTarget
    input.setRangeText('[Quote](<' + url + '>)', input.selectionStart, input.selectionEnd, 'end')
    edit(input.value)
  }

  function warn(event: BeforeUnloadEvent) {
    if (drafts.size) event.preventDefault()
  }

  onMount(() => {
    load()
    return flush
  })
</script>

<svelte:window onbeforeunload={warn} />

{#if failed}
  <button onclick={load}>Retry loading note</button>
{:else if draft}
  <div class="note">
    <textarea readonly={!!version} onpaste={paste} aria-label="Markdown" value={draft.text} oninput={(e) => edit(e.currentTarget.value)} onblur={flush}></textarea>
    <article {@attach cards} aria-label="Preview" data-anchor-kind="md" data-version={draft.version_id}>{@html preview}</article>
  </div>
  <small role="status">
    {#if draft.error}
      {draft.error}
      {#if draft.error === 'Couldn’t save'}<button onclick={flush}>Retry</button>{/if}
    {:else if draft.writing || draft.saved !== draft.text}
      Saving…
    {/if}
  </small>
{/if}

<style>
  .note { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 32ch), 1fr)); gap: var(--s-6); margin-block: var(--s-5); }
  textarea, article { color: var(--ink); font: var(--weight-regular) var(--text-read) / var(--leading-body) var(--font); min-width: 0; overflow-wrap: anywhere; }
  textarea { background: var(--paper); border: none; padding: var(--s-4); border-radius: var(--radius); min-height: 50vh; resize: vertical; }
  article { max-width: var(--measure); }
  article :global(:is(p, pre, blockquote, ul, ol, table, h1, h2, h3, h4)) { margin-bottom: var(--s-4); }
  article :global(:is(ul, ol)) { padding-left: 1.5em; }
  article :global(blockquote) { border-left: 2px solid var(--rule); padding-left: var(--s-4); }
  article :global(pre) { white-space: pre-wrap; }
  article :global(a) { color: inherit; }
  article :global(a.quote) { display: grid; gap: var(--s-2); padding: var(--s-4); border: var(--border) solid var(--rule); border-radius: var(--radius); text-decoration: none; }
  article :global(a.quote strong) { font-size: var(--text-lead); font-weight: var(--weight-semibold); }
</style>
