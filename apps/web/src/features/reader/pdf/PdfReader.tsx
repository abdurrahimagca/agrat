import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import { Button, IconButton } from '@/components/Button'
import { MenuItem } from '@/components/Menu'
import { SecretField } from '@/components/SecretField'
import { Appearance, Choice, tintOf } from '../Appearance'
import { Contents } from '../Contents'
import { Frame } from '../Frame'
import { listen, listenToSwipes, press, type ReaderInput, wheelTurns } from '../input'
import type { ReaderProps } from '../Reader'
import { Search } from '../Search'
import { useSettings } from '../settings'
import { useControls } from '../useControls'
import { initial, Pdf } from './pdf'
import 'pdfjs-dist/legacy/web/pdf_viewer.css'
import './PdfReader.css'

const closed = createStore(() => initial)

export default function PdfReader(props: ReaderProps) {
  const { t } = useTranslation('reader')
  const { opened, failed, fail } = props
  const container = useRef<HTMLDivElement>(null)
  const [pdf, setPdf] = useState<Pdf>()
  const { page, pages, zoom, fit, outline, password, reading } = useStore(pdf?.state ?? closed)
  const { layout, colors } = useSettings()
  const controls = useControls(props.file.id, container)
  const inPages = layout !== 'scroll'

  /** Whether there's nothing left to scroll that way, so moving on means another page. */
  function atEnd(by: 1 | -1) {
    const { scrollTop, scrollHeight, clientHeight } = container.current!
    return by > 0 ? scrollTop + clientHeight >= scrollHeight - 1 : scrollTop <= 0
  }
  const turnByWheel = useRef(wheelTurns(by => input.current.turn(by), atEnd))
  const input = useRef({} as ReaderInput & { turn: (by: 1 | -1) => void, swipe: (by: 1 | -1) => void })
  input.current = {
    turn: by => pdf?.turn(by),
    // Zoomed in, a finger moves the page around instead.
    swipe(by) {
      const { scrollWidth, clientWidth } = container.current!
      if (inPages && scrollWidth <= clientWidth + 1) pdf?.turn(by)
    },
    tap(side, byTouch) {
      if (controls.closePanel()) return
      if (inPages && side !== 'middle') pdf?.turn(side === 'right' ? 1 : -1)
      else if (byTouch) controls.toggle()
    },
    point: (y, byTouch) => controls.point(y, byTouch, container.current!.parentElement!.clientHeight),
    wheel(event) { if (inPages) turnByWheel.current(event) },
    key(event) {
      if (event.key === 'Escape') return controls.back()
      press(event, (by, sideways) => {
        const area = container.current!
        if (sideways || (inPages && atEnd(by))) pdf?.turn(by)
        else area.scrollBy({ top: by * area.clientHeight * 0.9, behavior: 'smooth' })
      })
    },
  }

  useEffect(() => {
    // pdf.js needs its container before it can open anything.
    if (!opened || !container.current) return
    const area = container.current
    const pdf = new Pdf(area)
    setPdf(pdf)
    const stop = new AbortController()
    const { signal } = stop
    pdf.open(opened).catch(error => {
      if (signal.aborted) return
      console.error(error)
      fail()
    })
    // With the room around it.
    const screen = area.parentElement!
    listen(screen, screen, () => input.current, signal)
    listenToSwipes(screen, by => input.current.swipe(by), signal)
    window.addEventListener('pagehide', () => pdf.keep(), { signal })
    const resizing = new ResizeObserver(() => pdf.resize())
    resizing.observe(area)
    area.focus()
    return () => {
      stop.abort()
      resizing.disconnect()
      pdf.close()
      setPdf(undefined)
    }
  }, [opened])

  const heading = outline.findLast(heading => heading.page !== undefined && heading.page <= page)
  return <Frame {...props} onKey={event => input.current.key(event)} controls={controls} ready={pages > 0} failed={failed}
    items={<MenuItem icon="rotate" onClick={() => pdf!.rotate()}>{t('rotate')}</MenuItem>}
    panels={{
      appearance: () => <Appearance>
        <Choice label={t('fit')} value={fit} onChange={fit => pdf!.fit(fit)}
          options={{ 'page-width': t('fitWidth'), 'page-fit': t('fitPage') }} />
      </Appearance>,
      search: () => <Search search={(...search) => pdf!.search(...search)} stop={() => pdf!.stopSearch()} />,
      contents: outline.length ? () => <Contents items={outline} current={heading} open={heading => {
        controls.closePanel()
        pdf!.goToHeading(heading)
      }} /> : undefined,
    }}
    bar={<>
      <input type="range" aria-label={t('page')} min={1} max={pages} value={page} onChange={event => pdf!.goTo(Number(event.target.value))} />
      <span className="reader-place">{page} / {pages}</span>
      <div className="reader-zoom">
        <IconButton icon="minus" label={t('zoomOut')} onClick={() => pdf!.zoom(1 / 1.1)} />
        <span>{Math.round(zoom * 100)}%</span>
        <IconButton icon="plus" label={t('zoomIn')} onClick={() => pdf!.zoom(1.1)} />
      </div>
      {reading && <p className="meta reader-note">{t('readingScan', { page: reading })}</p>}
    </>}>
    <div ref={container} className="pdf" data-tint={tintOf(colors.background)} data-layout={layout} data-fit={fit}
      data-reading={reading} tabIndex={-1}>
      <div className="pdfViewer" />
    </div>
    {password && <form className="reader-message" onSubmit={event => {
      event.preventDefault()
      pdf!.unlock(String(new FormData(event.currentTarget).get('password')))
    }}>
      <p role={password === 'wrong' ? 'alert' : undefined}>{t(password === 'wrong' ? 'passwordWrong' : 'passwordNeeded')}</p>
      <SecretField name="password" label={t('pdfPassword')} autoComplete="off" autoFocus />
      <Button main type="submit">{t('open')}</Button>
    </form>}
  </Frame>
}
