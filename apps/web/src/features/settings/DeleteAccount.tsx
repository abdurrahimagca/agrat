import { useTranslation } from 'react-i18next'
import { useDeleteAccount } from '@agrat/api-client'
import { derivePassword } from '@/features/keys/password'
import { ConfirmScreen } from './ConfirmScreen'
import { useAccount } from './useAccount'

export function DeleteAccount() {
  const { t } = useTranslation('settings')
  const { username, back, signedOut } = useAccount()
  const remove = useDeleteAccount()
  return <ConfirmScreen title={t('deleteAccount')} username={username} back={back}
    submit={async ({ password, code }) => {
      const { passwordKey } = await derivePassword(username, password)
      await remove.mutateAsync({ data: { password_key: passwordKey, totp_code: code } })
      await signedOut()
    }} />
}
