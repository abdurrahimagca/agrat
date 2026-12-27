import { useRef, useState } from 'react'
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
  const unsaved = useRef<{ timer: number, save: () => void }>(undefined)

  function save() {
    clearTimeout(unsaved.current?.timer)
    unsaved.current?.save()
    unsaved.current = undefined
  }
  function edit(text: string) {
    setDraft(text)
    clearTimeout(unsaved.current?.timer)
    const typed = text.trim()
    unsaved.current = typed ? {
      timer: window.setTimeout(save, 600),
      save: () => void rename(typed).catch(() => {}),
    } : undefined
  }
  // Also when the note closes while it's being typed.
  const [saveOnClose] = useState(() => () => save)

  return <h1 ref={saveOnClose} aria-label={name}>
    <textarea rows={1} maxLength={120} aria-label={t('noteName')} value={draft ?? name} spellCheck={false}
      onChange={event => edit(event.target.value.replace(/\n/g, ' '))}
      onBlur={() => { save(); setDraft(undefined) }}
      onKeyDown={event => {
        if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
        event.preventDefault()
        leave()
      }} />
    {/* As tall as the text, also where a text area can't size itself. */}
    <span aria-hidden>{draft ?? name}&#8203;</span>
  </h1>
}
