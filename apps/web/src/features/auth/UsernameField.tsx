import type { ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'
import { TextField } from '@/components/TextField'

export function UsernameField(props: Partial<ComponentProps<typeof TextField>>) {
  const { t } = useTranslation(['shared', 'keys'])
  return <TextField name="username" label={t('username')} autoComplete="username" autoCapitalize="none"
    spellCheck={false} pattern="\s*[A-Za-z0-9_]{3,32}\s*" hint={t('keys:username')} {...props} />
}
