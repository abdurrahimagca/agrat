import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useChangePassword } from '@agrat/api-client'
import { SecretField } from '@/components/SecretField'
import { keepLockedKey, lockedKey } from '@/features/auth/device'
import { lockWithNewPassword } from '@/features/keys/account'
import { beforeCode } from '@/features/keys/beforeCode'
import { checkGuessable, suggestPassphrase } from '@/features/keys/passphrase'
import { ConfirmScreen } from './ConfirmScreen'
import { useAccount } from './useAccount'

export function ChangePassword() {
  const { t } = useTranslation('settings')
  const { username, back } = useAccount()
  const change = useChangePassword()
  const [next, setNext] = useState('')
  const [keysFor] = useState(() => beforeCode<Awaited<ReturnType<typeof lockWithNewPassword>>>())
  return <ConfirmScreen title={t('changePassword')} username={username} back={back}
    submit={async ({ password, code }) => {
      await checkGuessable(next, [username])
      const current = lockedKey()
      const keys = await keysFor([username, password, next, current.locked_account_key],
        () => lockWithNewPassword(username, password, next, current.locked_account_key))
      await change.mutateAsync({ data: { ...keys, totp_code: code } })
      keepLockedKey({ ...current, locked_account_key: keys.locked_account_key })
      back()
    }}>
    <SecretField name="next" label={t('newPassword')} autoComplete="new-password" minLength={12} value={next}
      onValueChange={setNext} suggest={async () => setNext(await suggestPassphrase())} />
  </ConfirmScreen>
}
