import { useTranslation } from 'react-i18next'
import { Button } from '@/components/Button'
import { Icon } from '@/components/Icon'
import { sample, type Entry } from './sample'
import { LocalNote } from './LocalNote'

/** Preview text, until notes can be written. */
export function NotePages({ file, openBook }: { file: Entry, openBook: () => void }) {
  const { t } = useTranslation('files')
  if (!sample.some(entry => entry.id === file.id)) return <LocalNote file={file} />
  if (file.id !== 'thesis') return <article><h1>{file.name}</h1></article>
  return <>
    <article lang="tr">
      <h1>{file.name}</h1>
      <p>Şiir dört dizelik birimlerle ilerliyor. Her birimin sonu aynı dizeye dönüyor ve okur bir sonraki dönüşü beklemeye başlıyor.</p>
      <blockquote>
        Ne varlığa sevinirim<br />Ne yokluğa yerinirim
        <Button onClick={openBook}>
          <Icon small name="link" />{t('quoteSource', { title: 'Yunus Emre Divanı', page: 21 })}
        </Button>
      </blockquote>
      <p>Bu iki dize karşıtlık kuruyor ama ikisini de reddediyor. Geriye nakarattaki tek istek kalıyor.</p>
    </article>
    <article lang="tr">
      <h2>Yapılacaklar</h2>
      <p>Nakaratları say</p>
      <p>İkinci nüshayla karşılaştır</p>
      <p>Vezin tablosunu çıkar</p>
    </article>
  </>
}
