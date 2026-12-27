import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from '@tanstack/react-router'
import { useStartSignup } from '@agrat/api-client'
import { FormScreen } from '@/components/FormScreen'
import { TextField } from '@/components/TextField'
import { createAccountKey } from '@/features/keys/account'
import { canonicalUsername } from '@/features/keys/stretch'
import { Enroll, type Started } from './Enroll'
import { UsernameField } from './UsernameField'

export function SignUp() {
  const { t } = useTranslation('auth')
  const navigate = useNavigate()
  const signup = useStartSignup()
  const [started, setStarted] = useState<Started>()
  const [invite, setInvite] = useState('')
  const [username, setUsername] = useState('')

  if (started) return <Enroll {...started} action={t('createAccount')} back={() => setStarted(undefined)} />
  return <FormScreen title={t('createAccount')} action={t('continue')} back={() => void navigate({ to: '/sign-in' })}
    messages={{ 401: t('wrongInvite'), 409: t('usernameTaken') }}
    submit={async () => {
      const { data: enrollment } = await signup.mutateAsync({
        data: { invite: invite.trim(), username: canonicalUsername(username) },
      })
      setStarted({ enrollment, accountKey: await createAccountKey() })
    }}>
    <TextField autoFocus name="invite" label={t('invite')} autoComplete="off" autoCapitalize="none"
      spellCheck={false} value={invite} onValueChange={setInvite} />
    <UsernameField value={username} onValueChange={setUsername} />
  </FormScreen>
}
