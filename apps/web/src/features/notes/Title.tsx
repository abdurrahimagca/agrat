import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

type Props = {
  name: string
  rename: (name: string) => Promise<void>
  /** After Enter. */
  leave: () => void
}

/** The name of the note, at the top of its first page. Saves by itself. */
export function Title({ name, rename, leave }: Props) {
  const { t } = useTranslation('notes')
  // Only while it's being edited, so a rename from elsewhere shows up.
  const [draft, setDraft] = useState<string>()
  const pending = useRef(() => {})

  pending.current = () => {
    const typed = draft?.trim()
    if (typed && typed !== name) void rename(typed).catch(() => {})
  }
  useEffect(() => {
    const timer = setTimeout(() => pending.current(), 600)
    return () => clearTimeout(timer)
  }, [draft])
  useEffect(() => () => pending.current(), [])

  return <h1 aria-label={name}>
    <textarea rows={1} maxLength={120} aria-label={t('noteName')} value={draft ?? name} spellCheck={false}
      onChange={event => setDraft(event.target.value.replace(/\n/g, ' '))}
      onBlur={() => { pending.current(); setDraft(undefined) }}
      onKeyDown={event => {
        if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
        event.preventDefault()
        leave()
      }} />
    {/* As tall as the text, also where a text area can't size itself. */}
    <span aria-hidden>{draft ?? name}&#8203;</span>
  </h1>
}
