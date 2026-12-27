import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from '@tanstack/react-router'
import { useStartRecovery } from '@agrat/api-client'
import { ErrorAlert } from '@/components/Alert'
import { IconButton } from '@/components/Button'
import { Details } from '@/components/Details'
import { FormScreen } from '@/components/FormScreen'
import { SecretField } from '@/components/SecretField'
import { TextField } from '@/components/TextField'
import { unlockWithKit } from '@/features/keys/account'
import { deriveRecovery, groupKey, readKitFile, typedKit } from '@/features/keys/recovery'
import { Enroll, type Started } from './Enroll'
import { UsernameField } from './UsernameField'

export function Recover() {
  const { t } = useTranslation('auth')
  const navigate = useNavigate()
  const recovery = useStartRecovery()
  const [started, setStarted] = useState<Started>()
  const [username, setUsername] = useState('')
  const [key, setKey] = useState('')
  const [question, setQuestion] = useState('')
  const [fileError, setFileError] = useState<Error>()
  const file = useRef<HTMLInputElement>(null)

  async function open(chosen?: File) {
    if (!chosen) return
    try {
      const kit = readKitFile(await chosen.text())
      setUsername(kit.username)
      setKey(groupKey(kit.key))
      setQuestion(kit.question)
      setFileError(undefined)
    } catch (error) {
      setFileError(error as Error)
    }
  }

  if (started) return <Enroll {...started} action={t('recoverAccount')} back={() => setStarted(undefined)} />
  return <FormScreen title={t('recoverAccount')} action={t('continue')} back={() => void navigate({ to: '/sign-in' })}
    messages={{ 401: t('wrongRecovery') }}
    tools={<IconButton icon="openFile" label={t('openKitFile')} onClick={() => file.current?.click()} />}
    submit={async ({ answer }) => {
      const kit = typedKit(username, key)
      const derived = await deriveRecovery(kit, answer)
      const { data: enrollment } = await recovery.mutateAsync({
        data: { username: kit.username, recovery: derived.recovery },
      })
      if (!enrollment.locked_account_key) throw new Error('The API sent no account key')
      const accountKey = await unlockWithKit(kit, derived.wrappingKey, enrollment.locked_account_key)
      setStarted({ enrollment, accountKey })
    }}>
    <input ref={file} hidden type="file" aria-label={t('kitFile')} accept=".json,application/json" onChange={e => {
      void open(e.target.files?.[0])
      // So the same file can be chosen again.
      e.target.value = ''
    }} />
    {fileError && <ErrorAlert error={fileError} />}
    <UsernameField autoFocus value={username} onValueChange={setUsername} />
    <TextField name="key" label={t('recoveryKey')} autoComplete="off" autoCapitalize="none" spellCheck={false}
      value={key} onValueChange={setKey} />
    {question && <Details items={[[t('secretQuestion'), question]]} />}
    <SecretField name="answer" label={t('secretAnswer')} autoComplete="off" />
  </FormScreen>
}
