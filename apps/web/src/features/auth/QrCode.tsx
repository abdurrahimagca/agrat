import { useTranslation } from 'react-i18next'
import { encode } from 'uqr'
import './QrCode.css'

export function QrCode({ uri }: { uri: string }) {
  const { t } = useTranslation('auth')
  // Phone cameras want light around the code.
  const { size, data } = encode(uri, { border: 4 })
  const path = data.flatMap((row, y) => row.map((dark, x) => dark ? `M${x} ${y}h1v1h-1z` : '')).join('')
  // On a phone there's no second screen to scan from, so it's also a link.
  return <a className="qr" href={uri} aria-label={t('openAuthenticator')}>
    <svg viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" aria-hidden="true"><path d={path} /></svg>
  </a>
}
