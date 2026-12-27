import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useRotateRecovery } from '@agrat/api-client'
import { emptyDraft, RecoverySteps } from '@/features/auth/RecoverySteps'
import { lockedKey } from '@/features/auth/device'
import { replaceKit } from '@/features/keys/account'
import { ConfirmScreen } from './ConfirmScreen'
import { useAccount } from './useAccount'

export function ReplaceKit() {
  const { t } = useTranslation('settings')
  const { username, back } = useAccount()
  const rotate = useRotateRecovery()
  const [draft, setDraft] = useState(emptyDraft)
  const [confirming, setConfirming] = useState(false)
  const { kit, answer } = draft

  // Save the new kit first. Until the last step, the old one keeps working.
  if (!kit || !confirming) return <RecoverySteps username={username} draft={draft} setDraft={setDraft} back={back}
    next={() => setConfirming(true)} />
  return <ConfirmScreen title={t('replaceKit')} username={username} back={() => setConfirming(false)}
    submit={async ({ password, code }) => {
      const keys = await replaceKit(password, lockedKey().locked_account_key, kit, answer)
      await rotate.mutateAsync({ data: { ...keys, totp_code: code } })
      back()
    }} />
}
