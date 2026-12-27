import { lazy, Suspense, useState } from 'react'
import { Attachment } from './AttachmentView'
import type { Entry } from './entries'
import type { Act } from './EntryActions'
import { FileTools } from './FileTools'
import './FileView.css'

// The editor is large, and only needed once a note is open.
const Note = lazy(() => import('@/features/notes/Note'))

type Props = { file: Entry, act: Act, rename: (name: string) => Promise<void>, close: () => void }

export function FileView({ file, act, rename, close }: Props) {
  const [drawing, setDrawing] = useState(false)
  return <>
    <FileTools file={file} drawing={drawing} setDrawing={setDrawing} act={act} close={close} />
    <section className={drawing ? 'canvas' : ''}>
      {file.kind === 'attachment' ? <Attachment file={file} /> : <Suspense><Note file={file} rename={rename} /></Suspense>}
    </section>
  </>
}
