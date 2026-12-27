import { Attachment } from './AttachmentView'
import { useState } from 'react'
import { BookPage } from './BookPage'
import { FileTools, type Paper } from './FileTools'
import { NotePages } from './NotePages'
import type { Entry } from './sample'
import './FileView.css'

type Props = {
  file: Entry
  openBook: () => void
  close: () => void
}

export function FileView({ file, openBook, close }: Props) {
  const [drawing, setDrawing] = useState(false)
  const [chosen, setPaper] = useState<Paper>('Sepia')
  const paper = file.kind === 'book' ? chosen : undefined

  return <>
    <FileTools attachment={file.kind === 'attachment'} drawing={drawing} setDrawing={setDrawing} paper={paper} setPaper={setPaper} close={close} />
    <section className={drawing ? 'canvas' : ''} data-paper={drawing ? undefined : paper}>
      {file.kind === 'attachment' ? <Attachment file={file} /> : paper ? <BookPage paper={paper} /> : <NotePages file={file} openBook={openBook} />}
    </section>
  </>
}
