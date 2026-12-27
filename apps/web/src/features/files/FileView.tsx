import { lazy, Suspense, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { IconButton } from '@/components/Button'
import { formatOf } from '@/features/reader/format'
import { Attachment } from './AttachmentView'
import type { Entry } from './entries'
import { FileTools } from './FileTools'
import { updateEntry } from './library'
import './FileView.css'

// These are large, and only needed once such a file is open.
const Note = lazy(() => import('@/features/notes/Note'))
const Reader = lazy(() => import('@/features/reader/Reader'))

export function FileView({ file }: { file: Entry }) {
  const { t } = useTranslation('files')
  const [drawing, setDrawing] = useState(false)
  if (formatOf(file)) return <Suspense>
    <Reader file={file} />
  </Suspense>
  return <>
    <FileTools file={file}>
      {file.kind === 'note' && <IconButton icon="draw" label={t('draw')} aria-pressed={drawing} onClick={() => setDrawing(!drawing)} />}
    </FileTools>
    <section className={drawing ? 'canvas' : ''}>
      {file.kind === 'attachment' ? <Attachment file={file} /> : <Suspense><Note file={file} rename={name => updateEntry(file.id, { name })} /></Suspense>}
    </section>
  </>
}
