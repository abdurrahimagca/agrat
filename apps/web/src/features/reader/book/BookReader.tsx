import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Appearance } from '../Appearance'
import { Contents } from '../Contents'
import { Frame } from '../Frame'
import { listen, press, type ReaderInput, wheelTurns } from '../input'
import type { ReaderProps } from '../Reader'
import { Search } from '../Search'
import { useSettings } from '../settings'
import { Store, useStore } from '../store'
import { useControls } from '../useControls'
import { Book, initial } from './book'
import './BookReader.css'

const closed = new Store(initial)

export default function BookReader(props: ReaderProps) {
  const { t } = useTranslation('reader')
  const { opened, failed, fail } = props
  const area = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLDivElement>(null)
  const [book, setBook] = useState<Book>()
  const { open, progress, chapter, chapters, fixed } = useStore(book ?? closed)
  const settings = useSettings()
  const { layout, colors } = settings
  const controls = useControls(props)
  const inPages = layout !== 'scroll' || fixed

  const turnByWheel = useRef(wheelTurns(by => input.current.turn(by)))
  const input = useRef({} as ReaderInput & { turn: (by: 1 | -1) => void })
  input.current = {
    turn: by => book?.turn(by, false),
    tap(side, byTouch) {
      if (controls.closePanel()) return
      if (inPages && side !== 'middle') book?.turn(side === 'right' ? 1 : -1, true)
      else if (byTouch) controls.toggle()
    },
    point: (y, byTouch) => controls.point(y, byTouch, area.current!.clientHeight),
    wheel(event) { if (inPages) turnByWheel.current(event) },
    key(event) {
      if (event.key === 'Escape') controls.back()
      else press(event, (by, sideways) => book?.turn(by, sideways))
    },
  }

  useEffect(() => {
    if (!opened || !area.current) return
    const book = new Book(sheet.current!, area.current, () => input.current)
    setBook(book)
    const stop = new AbortController()
    const { signal } = stop
    book.open(opened, settings, colors).catch(error => {
      if (signal.aborted) return
      console.error(error)
      fail()
    })
    listen(area.current, area.current, () => input.current, signal)
    window.addEventListener('pagehide', () => book.keep(), { signal })
    area.current.focus()
    return () => {
      stop.abort()
      book.close()
      setBook(undefined)
    }
  }, [opened])

  useEffect(() => { if (open) book!.look(settings, colors) }, [book, open, settings])

  return <Frame {...props} controls={controls} ready={open} failed={failed}
    panels={{
      appearance: () => <Appearance text={!fixed} layout={!fixed} />,
      search: () => <Search search={(query, signal, onFound) => book!.search(query, signal, '#fe5000', onFound)}
        stop={() => book!.stopSearch()} />,
      contents: chapters.length ? () => <Contents items={chapters} current={chapters.find(({ label }) => label === chapter)}
        open={chapter => {
          controls.closePanel()
          book!.goToChapter(chapter)
        }} /> : undefined,
    }}
    bar={<>
      <input type="range" aria-label={t('progress')} min={0} max={1} step={0.001} value={progress}
        onChange={event => book!.goToFraction(Number(event.target.value))} />
      <span className="reader-place">{Math.round(progress * 100)}%</span>
    </>}>
    <div ref={area} className="book" data-layout={fixed ? 'fixed' : layout} tabIndex={-1}>
      <div ref={sheet} />
    </div>
  </Frame>
}
