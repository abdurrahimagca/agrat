import type { Paper } from './FileTools'

/** Preview text, until books can be opened. */
export function BookPage({ paper }: { paper: Paper }) {
  return <article className="book" data-paper={paper} lang="tr">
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
  </article>
}
