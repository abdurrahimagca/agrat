import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Excerpt } from './find'

export type Found = Excerpt & {
  id: string
  /** Where it is in the file, compared to the others. */
  order: number
  /** The page or chapter, for people. */
  place: string
  open: () => void
}

type Props = {
  /** Reports matches as it finds them, how many scanned pages it still has to read, and how many it couldn't. */
  search: (query: string, signal: AbortSignal, onFound: (found: Found[]) => void, onLeft: (pages: number, unread: number) => void) => Promise<void>
  stop: () => void
}

const most = 500

export function Search({ search, stop }: Props) {
  const { t } = useTranslation('reader')
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<Found[]>([])
  const [{ left, unread }, setScans] = useState({ left: 0, unread: 0 })
  const [searching, setSearching] = useState(false)
  // Ends the search that's running, if any.
  const running = useRef(() => {})
  const [attach] = useState(() => (input: HTMLInputElement) => {
    input.focus({ preventScroll: true })
    return () => running.current()
  })

  function look(query: string) {
    running.current()
    const text = query.trim()
    setQuery(query)
    setFound([])
    setScans({ left: 0, unread: 0 })
    setSearching(!!text)
    if (!text) return
    const abort = new AbortController()
    const { signal } = abort
    const timer = setTimeout(() => {
      search(text, signal,
        found => { if (!signal.aborted) setFound(all => [...all, ...found].sort((a, b) => a.order - b.order)) },
        (left, unread) => { if (!signal.aborted) setScans({ left, unread }) },
      ).catch(() => {}).finally(() => { if (!signal.aborted) setSearching(false) })
    }, 250)
    running.current = () => {
      clearTimeout(timer)
      abort.abort()
      stop()
      running.current = () => {}
    }
  }

  return <>
    <input ref={attach} type="search" aria-label={t('searchFile')} placeholder={t('searchFile')} autoComplete="off"
      value={query} onChange={event => look(event.target.value)} />
    <ul>
      {found.slice(0, most).map(({ id, place, before, match, after, open }) => <li key={id}>
        <button className="reader-row" onClick={open}>
          <span className="reader-excerpt">{before}<mark>{match}</mark>{after}</span>
          <span className="meta">{place}</span>
        </button>
      </li>)}
    </ul>
    <p className="meta" role="status">
      {left > 0 ? t('scansLeft', { number: left }) : searching ? !found.length && t('searching')
        : found.length > most ? t('moreMatches', { number: most }) : query.trim() && !found.length && !unread && t('noMatches')}
    </p>
    {unread > 0 && <p className="meta" role="alert">{t('scansUnread', { number: unread })}</p>}
  </>
}
