import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useDeleteAccount } from '@agrat/api-client'
import { beforeCode } from '@/features/keys/beforeCode'
import { derivePassword } from '@/features/keys/password'
import { ConfirmScreen } from './ConfirmScreen'
import { useOpenAccount } from '@/features/auth/device'
import { deleteLocalFiles } from '@/features/files/storage'
import { useAccount } from './useAccount'

export function DeleteAccount() {
  const { t } = useTranslation('settings')
  const { username, back, signedOut } = useAccount()
  const account = useOpenAccount()!
  const remove = useDeleteAccount()
  const [keysFor] = useState(() => beforeCode<Awaited<ReturnType<typeof derivePassword>>>())
  return <ConfirmScreen title={t('deleteAccount')} username={username} back={back}
    submit={async ({ password, code }) => {
      const { passwordKey } = await keysFor([username, password], () => derivePassword(username, password))
      await remove.mutateAsync({ data: { password_key: passwordKey, totp_code: code } })
      try { await deleteLocalFiles(account.owner) } finally { await signedOut() }
    }} />
}
