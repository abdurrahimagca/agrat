import { lazy, Suspense, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { IconButton } from '@/components/Button'
import { formatOf } from '@/features/reader/format'
import { Attachment } from './AttachmentView'
import type { Entry } from './entries'
import type { Act } from './EntryActions'
import { FileTools } from './FileTools'
import './FileView.css'

// These are large, and only needed once such a file is open.
const Note = lazy(() => import('@/features/notes/Note'))
const Reader = lazy(() => import('@/features/reader/Reader'))

/** Reading with nothing else on screen. The header can still show up for a moment. */
export type Focus = 'off' | 'hidden' | 'shown'

type Props = {
  file: Entry
  act: Act
  rename: (name: string) => Promise<void>
  close: () => void
  focus: Focus
  setFocus: (focus: Focus) => void
}

export function FileView({ file, act, rename, close, focus, setFocus }: Props) {
  const { t } = useTranslation('files')
  const [drawing, setDrawing] = useState(false)
  if (formatOf(file)) return <Suspense>
    <Reader file={file} act={act} close={close} focus={focus} setFocus={setFocus} />
  </Suspense>
  return <>
    <FileTools file={file} act={act} close={close}>
      {file.kind === 'note' && <IconButton icon="draw" label={t('draw')} aria-pressed={drawing} onClick={() => setDrawing(!drawing)} />}
    </FileTools>
    <section className={drawing ? 'canvas' : ''}>
      {file.kind === 'attachment' ? <Attachment file={file} /> : <Suspense><Note file={file} rename={rename} /></Suspense>}
    </section>
  </>
}
