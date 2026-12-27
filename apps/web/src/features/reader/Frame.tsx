import { type CSSProperties, type ReactNode, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert } from '@/components/Alert'
import { IconButton } from '@/components/Button'
import { MenuItem } from '@/components/Menu'
import { FileTools } from '@/features/files/FileTools'
import type { ReaderProps } from './Reader'
import { useSettings } from './settings'
import { isDark } from './themes'
import type { Controls, Panel } from './useControls'

type Props = ReaderProps & {
  controls: Controls
  ready: boolean
  panels: Partial<Record<Panel, () => ReactNode>>
  /** For the menu. */
  items?: ReactNode
  bar: ReactNode
  /** The pages. */
  children: ReactNode
}

function download(blob: Blob, name: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
}

/** The header buttons, panels, bar and ruler around the pages of any format. */
export function Frame({ controls, ready, panels, items, bar, children, ...props }: Props) {
  const { file, act, close, focus, setFocus, opened, failed } = props
  const { t } = useTranslation(['reader', 'files'])
  const { colors, ruler, size, leading } = useSettings()
  const { panel, setPanel, pointer } = controls
  const half = ruler * size * leading / 2
  const Content = panel && panels[panel]

  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      // Menus and dialogs close themselves first.
      if (event.key === 'Escape' && !(event.target as Element).closest('[role=menu], [role=dialog]')) controls.back()
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  })

  return <>
    <FileTools file={file} act={act} close={close} items={<>
      {ready && <>
        <MenuItem icon="search" onClick={() => setPanel('search')}>{t('search')}</MenuItem>
        {panels.contents && <MenuItem icon="contents" onClick={() => setPanel('contents')}>{t('contents')}</MenuItem>}
        {focus === 'off' && <MenuItem icon="focus" onClick={() => setFocus('hidden')}>{t('focus')}</MenuItem>}
        {items}
      </>}
      {opened && <MenuItem icon="download" onClick={() => download(opened.blob, file.name)}>{t('files:download')}</MenuItem>}
    </>}>
      {focus !== 'off' && <IconButton icon="focus" label={t('leaveFocus')} aria-pressed onClick={() => setFocus('off')} />}
      {ready && panels.appearance && <IconButton icon="appearance" label={t('appearance')} aria-pressed={panel === 'appearance'}
        onClick={() => setPanel(panel === 'appearance' ? undefined : 'appearance')} />}
    </FileTools>
    <section className="reader" aria-busy={!ready && !failed} onPointerLeave={controls.leave}
      style={{ '--page': colors.background, '--text': colors.text, '--link': colors.link, '--scheme': isDark(colors) ? 'dark' : 'light' } as CSSProperties}>
      {failed ? <div className="reader-message"><Alert>{t('openFailed')}</Alert></div> : children}
      {ruler > 0 && ready && <>
        <div className="reader-dim" style={{ top: 0, height: Math.max(0, pointer - half) }} />
        <div className="reader-dim" style={{ top: pointer + half, bottom: 0 }} />
      </>}
      {ready && <div className="reader-bar" data-shown={controls.bar || undefined}>{bar}</div>}
    </section>
    {Content && ready && <section className="reader-panel" aria-label={t(panel)}>{Content()}</section>}
  </>
}
