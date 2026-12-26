import { useState } from 'react'
import { CaseSensitive, Ellipsis, Link2, Pencil } from 'lucide-react'
import { useHealth } from '@agrat/api-client'
import type { Entry } from './library'

function Connection() {
  const { isPending, isSuccess } = useHealth({ query: { retry: false } })
  return <output>{isPending ? 'Connecting…' : isSuccess ? 'Connected' : 'Offline'}</output>
}

type Props = {
  file: Entry
  openBook: () => void
  close: () => void
}

export function FileView({ file, openBook, close }: Props) {
  const book = file.kind === 'book'
  const [drawing, setDrawing] = useState(false)
  const [paper, setPaper] = useState('Sepia')

  return <>
    <div className="tools">
      <button aria-label="Draw" aria-pressed={drawing} onClick={() => setDrawing(!drawing)}><Pencil /></button>
      {book && <button aria-label="Appearance" popoverTarget="appearance"><CaseSensitive /></button>}
      <button aria-label="More" popoverTarget="more"><Ellipsis /></button>
    </div>
    <div popover="auto" id="appearance">
      {['Auto', 'White', 'Sepia', 'Black'].map(color =>
        <button key={color} data-paper={color} aria-pressed={color === paper}
          onClick={() => setPaper(color)}>{color}</button>)}
    </div>
    <div popover="auto" id="more">
      <Connection />
      <button onClick={close}>Close file</button>
    </div>
    <section className={drawing ? 'canvas' : ''} data-paper={book && !drawing ? paper : undefined}>
      {book ? <article className="book" data-paper={paper} lang="tr">
        <h1>Bana Seni Gerek Seni</h1>
        <p>Aşkın aldı benden beni<br />
          <mark>Bana seni gerek seni</mark><br />
          Ben yanarım dünü günü<br />
          <mark>Bana seni gerek seni</mark></p>
        <p>Ne varlığa sevinirim<br />
          Ne yokluğa yerinirim<br />
          Aşkın ile avunurum<br />
          <mark>Bana seni gerek seni</mark></p>
        <small>21</small>
      </article> : <>
        <article lang={file.id === 'thesis' ? 'tr' : undefined}>
          <h1>{file.name}</h1>
          {file.id === 'thesis' && <>
            <p>Şiir dört dizelik birimlerle ilerliyor. Her birimin sonu aynı dizeye dönüyor ve okur bir sonraki dönüşü beklemeye başlıyor.</p>
            <blockquote>
              Ne varlığa sevinirim<br />Ne yokluğa yerinirim
              <button onClick={openBook}><Link2 size={16} />Yunus Emre Divanı, page 21</button>
            </blockquote>
            <p>Bu iki dize karşıtlık kuruyor ama ikisini de reddediyor. Geriye nakarattaki tek istek kalıyor.</p>
          </>}
        </article>
        {file.id === 'thesis' && <article lang="tr">
          <h2>Yapılacaklar</h2>
          <p>Nakaratları say</p>
          <p>İkinci nüshayla karşılaştır</p>
          <p>Vezin tablosunu çıkar</p>
        </article>}
      </>}
    </section>
  </>
}
