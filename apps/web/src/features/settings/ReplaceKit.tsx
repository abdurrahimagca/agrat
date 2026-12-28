import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useRotateRecovery } from '@agrat/api-client'
import { emptyDraft, RecoverySteps } from '@/features/auth/RecoverySteps'
import { lockedKey } from '@/features/auth/device'
import { replaceKit } from '@/features/keys/account'
import { beforeCode } from '@/features/keys/beforeCode'
import { ConfirmScreen } from './ConfirmScreen'
import { useAccount } from './useAccount'

const newKeys = () => beforeCode<Awaited<ReturnType<typeof replaceKit>>>()

export function ReplaceKit() {
  const { t } = useTranslation('settings')
  const { username, back } = useAccount()
  const rotate = useRotateRecovery()
  const [draft, setDraft] = useState(emptyDraft)
  const [confirming, setConfirming] = useState(false)
  const [keysFor, setKeysFor] = useState(newKeys)
  const { kit, answer } = draft

  // Save the new kit first. Until the last step, the old one keeps working.
  if (!kit || !confirming) return <RecoverySteps username={username} draft={draft} setDraft={setDraft} back={back}
    next={() => setConfirming(true)} />
  return <ConfirmScreen title={t('replaceKit')} username={username} back={() => {
    // They would outlive the form that asked for the password.
    setKeysFor(newKeys)
    setConfirming(false)
  }}
    submit={async ({ password, code }) => {
      const locked = lockedKey().locked_account_key
      const keys = await keysFor([password, locked, kit.username, kit.key, answer],
        () => replaceKit(password, locked, kit, answer))
      await rotate.mutateAsync({ data: { ...keys, totp_code: code } })
      back()
    }} />
}
