import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { IconButton } from '@/components/Button'
import { TextField } from '@/components/TextField'
import { groupKey } from '@/features/keys/recovery'

/** For typing or pasting into an authenticator app that can't scan the code. */
export function SetupKey({ value }: { value: string }) {
  const { t } = useTranslation('auth')
  const [copied, setCopied] = useState(false)
  return <TextField name="setup" label={t('setupKey')} readOnly value={groupKey(value)}>
    <IconButton icon={copied ? 'check' : 'copy'} label={t(copied ? 'copied' : 'copySetupKey')} onClick={async () => {
      await navigator.clipboard.writeText(value)
      setCopied(true)
    }} />
  </TextField>
}
