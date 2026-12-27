import { useEffect, useRef, useState } from 'react'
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
  /** Reports matches as it finds them, and how many scanned pages it still has to read. */
  search: (query: string, signal: AbortSignal, onFound: (found: Found[]) => void, onLeft: (pages: number) => void) => Promise<void>
  stop: () => void
}

const most = 500

export function Search({ search, stop }: Props) {
  const { t } = useTranslation('reader')
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<Found[]>([])
  const [left, setLeft] = useState(0)
  const [searching, setSearching] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const start = useRef({ search, stop })
  start.current = { search, stop }

  useEffect(() => input.current?.focus({ preventScroll: true }), [])
  useEffect(() => {
    const text = query.trim()
    setFound([])
    setLeft(0)
    setSearching(!!text)
    if (!text) return
    const abort = new AbortController()
    const { signal } = abort
    const timer = setTimeout(() => {
      start.current.search(text, signal,
        found => { if (!signal.aborted) setFound(all => [...all, ...found].sort((a, b) => a.order - b.order)) },
        left => { if (!signal.aborted) setLeft(left) },
      ).catch(() => {}).finally(() => { if (!signal.aborted) setSearching(false) })
    }, 250)
    return () => {
      clearTimeout(timer)
      abort.abort()
      start.current.stop()
    }
  }, [query])

  return <>
    <input ref={input} type="search" aria-label={t('searchFile')} placeholder={t('searchFile')} autoComplete="off"
      value={query} onChange={event => setQuery(event.target.value)} />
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
        : found.length > most ? t('moreMatches', { number: most }) : query.trim() && !found.length && t('noMatches')}
    </p>
  </>
}
