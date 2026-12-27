import { useState } from 'react'
import { Attachment } from './AttachmentView'
import type { Entry } from './entries'
import type { Act } from './EntryActions'
import { FileTools } from './FileTools'
import { LocalNote } from './LocalNote'
import './FileView.css'

type Props = { file: Entry, act: Act, close: () => void }

export function FileView({ file, act, close }: Props) {
  const [drawing, setDrawing] = useState(false)
  return <>
    <FileTools file={file} drawing={drawing} setDrawing={setDrawing} act={act} close={close} />
    <section className={drawing ? 'canvas' : ''}>
      {file.kind === 'attachment' ? <Attachment file={file} /> : <LocalNote file={file} />}
    </section>
  </>
}
