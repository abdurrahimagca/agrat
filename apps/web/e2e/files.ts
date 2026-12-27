import { crc32 } from 'node:zlib'
import type { Browser } from 'playwright'

/** A ZIP without compression, which is enough for an EPUB. */
function zip(files: Record<string, string>) {
  const parts: Buffer[] = []
  const entries: Buffer[] = []
  let offset = 0
  for (const [name, text] of Object.entries(files)) {
    const data = Buffer.from(text)
    const path = Buffer.from(name)
    // From the version needed to the length of the extra field, the same in both headers.
    const info = Buffer.alloc(26)
    info.writeUInt16LE(20, 0)
    info.writeUInt16LE(0x800, 2)
    info.writeUInt32LE(crc32(data), 10)
    info.writeUInt32LE(data.length, 14)
    info.writeUInt32LE(data.length, 18)
    info.writeUInt16LE(path.length, 22)
    const local = Buffer.concat([Buffer.from('PK\x03\x04'), info, path, data])
    const rest = Buffer.alloc(14)
    rest.writeUInt32LE(offset, 10)
    entries.push(Buffer.concat([Buffer.from('PK\x01\x02\x14\x00'), info, rest, path]))
    parts.push(local)
    offset += local.length
  }
  const directory = Buffer.concat(entries)
  const end = Buffer.alloc(22)
  end.write('PK\x05\x06', 'latin1')
  end.writeUInt16LE(entries.length, 8)
  end.writeUInt16LE(entries.length, 10)
  end.writeUInt32LE(directory.length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...parts, directory, end])
}

const chapters = ['Birinci Bölüm', 'İkinci Bölüm', 'Üçüncü Bölüm']

/** A book that also tries to run scripts and to load a picture from another server. */
export function epub() {
  const chapter = (title: string, index: number) => `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml"><head><title>${title}</title><meta http-equiv="refresh" content="0;url=https://example.com/"/>
<script>top.hacked = 'inline'</script><script src="book.js"></script></head>
<body onload="top.hacked = 'handler'"><h1>${title}</h1>
<iframe src="https://example.com/frame"></iframe>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="60" height="20"><a xlink:href="c2.xhtml"><rect width="60" height="20"/></a></svg>
<img src="https://example.com/tracker.png" onerror="top.hacked = 'picture'" alt="" />
${Array.from({ length: 30 }, (_, i) => `<p>${i} Aşkın aldı benden beni, bana seni gerek seni. Ben yanarım dünü günü, bana seni gerek seni.${i === 20 && index === 1 ? ' Işıklı kelebek.' : ''}</p>`).join('\n')}
</body></html>`
  return zip({
    mimetype: 'application/epub+zip',
    'META-INF/container.xml': `<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
<rootfiles><rootfile full-path="book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`,
    'book.opf': `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">smoke</dc:identifier><dc:title>Kitap</dc:title><dc:language>tr</dc:language></metadata>
<manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="js" href="book.js" media-type="text/javascript"/>
${chapters.map((_, i) => `<item id="c${i}" href="c${i}.xhtml" media-type="application/xhtml+xml"/>`).join('')}</manifest>
<spine>${chapters.map((_, i) => `<itemref idref="c${i}"/>`).join('')}</spine></package>`,
    'nav.xhtml': `<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body><nav epub:type="toc"><ol>
${chapters.map((title, i) => `<li><a href="c${i}.xhtml">${title}</a></li>`).join('')}</ol></nav></body></html>`,
    'book.js': `top.hacked = 'file'`,
    ...Object.fromEntries(chapters.map((title, i) => [`c${i}.xhtml`, chapter(title, i)])),
  })
}

const words = ['kelebek', 'pencere', 'yağmur', 'çiçek', 'gökyüzü', 'şemsiye']

/** One PDF with text and one with only pictures of the same pages, like a scanner makes. */
export async function pdfs(browser: Browser) {
  const page = await browser.newPage({ viewport: { width: 794, height: 1123 }, deviceScaleFactor: 2.5 })
  const sheet = (word: string, i: number) => `<div style="box-sizing:border-box;width:794px;height:1122px;padding:90px;font:22px/1.7 Georgia,serif;background:#fff;break-after:page">
<h1>Sayfa ${i + 1}</h1>${`<p>Bana seni gerek seni. Bu sayfanın sözcüğü ${word}, başka yerde geçmiyor.</p>`}${'<p>Ne varlığa sevinirim, ne yokluğa yerinirim. Aşkın ile avunurum, bana seni gerek seni.</p>'.repeat(6)}</div>`
  const options = { width: '794px', height: '1123px', printBackground: true, outline: true, tagged: true }
  await page.setContent(`<body style="margin:0">${words.map(sheet).join('')}`)
  const text = await page.pdf(options)
  const pictures: string[] = []
  for (const [i, word] of words.entries()) {
    await page.setContent(`<body style="margin:0">${sheet(word, i)}`)
    pictures.push((await page.screenshot({ type: 'jpeg', quality: 80 })).toString('base64'))
  }
  await page.setContent(`<body style="margin:0">${pictures.map(data => `<img style="display:block;width:794px;height:1122px;break-after:page" src="data:image/jpeg;base64,${data}">`).join('')}`)
  const scan = await page.pdf({ ...options, outline: false })
  await page.close()
  return { text, scan, words }
}
