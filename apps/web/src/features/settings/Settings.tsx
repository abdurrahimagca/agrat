import { useTranslation } from 'react-i18next'
import { Link } from '@tanstack/react-router'
import { Icon } from '@/components/Icon'
import { LanguageMenu } from '@/components/LanguageMenu'
import { type Language, languages } from '@/i18n/resources'
import { Devices } from './Devices'
import './Settings.css'

export function Settings() {
  const { t, i18n } = useTranslation('settings')
  return <section className="settings">
    <div>
      <Devices />
      <h2>{t('account')}</h2>
      <ul>
        <li><Link className="button" to="/settings/password">{t('changePassword')}<Icon name="forward" /></Link></li>
        <li><Link className="button" to="/settings/recovery-kit">{t('replaceKit')}<Icon name="forward" /></Link></li>
        <li><Link className="button" to="/settings/delete">{t('deleteAccount')}<Icon name="forward" /></Link></li>
      </ul>
      <h2>{t('language')}</h2>
      <ul>
        <li><div>{languages[i18n.language as Language]}</div><LanguageMenu /></li>
      </ul>
    </div>
  </section>
}
