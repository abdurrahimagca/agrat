import { useState } from 'react'
import { Toggle } from '@base-ui/react/toggle'
import { ToggleGroup } from '@base-ui/react/toggle-group'
import { useHealth } from '@agrat/api-client'
import { Button, IconButton } from './components/Button'
import { Icon } from './components/icons'
import { Menu, MenuItem, Popover } from './components/Popups'
import { strings } from './strings'
import type { Entry } from './library'

const papers = ['Auto', 'White', 'Sepia', 'Black']

function Connection() {
  const { isPending, isSuccess } = useHealth({ query: { retry: false } })
  return <>{isPending ? strings.connecting : isSuccess ? strings.connected : strings.offline}</>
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
      <IconButton icon="draw" label={strings.draw} aria-pressed={drawing} onClick={() => setDrawing(!drawing)} />
      {book && <Popover label={strings.appearance}
        trigger={<IconButton icon="appearance" label={strings.appearance} />}>
        <ToggleGroup className="papers" value={[paper]} onValueChange={([chosen]) => chosen && setPaper(chosen)}>
          {papers.map(color => <Toggle key={color} value={color} data-paper={color}>{color}</Toggle>)}
        </ToggleGroup>
      </Popover>}
      <Menu title={<Connection />} trigger={<IconButton icon="more" label={strings.more} />}>
        <MenuItem onClick={close}>{strings.closeFile}</MenuItem>
      </Menu>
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
              <Button onClick={openBook}><Icon small name="link" />Yunus Emre Divanı, page 21</Button>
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
