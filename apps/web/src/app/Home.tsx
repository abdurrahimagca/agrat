import { useTranslation } from 'react-i18next'
import { Link } from '@tanstack/react-router'
import './Home.css'

type Props = {
  onClick?: () => void
  /** Only the logo. */
  small?: boolean
}

export function Home({ onClick, small = false }: Props) {
  const { t } = useTranslation('app')
  return <Link to="/" className="button home" aria-label={t('home')} onClick={onClick}>
    <img src="/favicon.svg" alt="" />{!small && 'agrat'}
  </Link>
}
