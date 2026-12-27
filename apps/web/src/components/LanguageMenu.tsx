import { useTranslation } from 'react-i18next'
import { type Language, languages } from '@/i18n/resources'
import { IconButton } from './Button'
import { Menu, MenuChoices } from './Menu'

export function LanguageMenu() {
  const { t, i18n } = useTranslation()
  return <Menu trigger={<IconButton icon="language" label={t('language')} />}>
    <MenuChoices value={i18n.language as Language} options={languages}
      onChange={language => void i18n.changeLanguage(language)} />
  </Menu>
}
