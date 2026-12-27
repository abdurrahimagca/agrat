import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { CodeField } from '@/components/CodeField'
import { FormScreen } from '@/components/FormScreen'
import { SecretField } from '@/components/SecretField'

type Props = {
  title: string
  username: string
  back: () => void
  submit: (values: Record<string, string>) => Promise<void>
  /** Between the current password and the code. */
  children?: ReactNode
}

/** Changes to the account need the password and a code again. */
export function ConfirmScreen({ title, username, back, submit, children }: Props) {
  const { t } = useTranslation('settings')
  // A wrong password usually fails on the device already.
  return <FormScreen title={title} action={title} back={back} messages={{ 401: t('wrongPasswordOrCode') }}
    submit={submit}>
    {/* So password managers know which account it is. */}
    <input hidden readOnly autoComplete="username" value={username} />
    <SecretField autoFocus name="password" label={t('password')} autoComplete="current-password" />
    {children}
    <CodeField />
  </FormScreen>
}
