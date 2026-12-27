import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useFinishEnrollment, type Enrollment } from '@agrat/api-client'
import { CodeField } from '@/components/CodeField'
import { FormScreen } from '@/components/FormScreen'
import { SecretField } from '@/components/SecretField'
import { newCredentials } from '@/features/keys/account'
import { checkGuessable, suggestPassphrase } from '@/features/keys/passphrase'
import { checkNewPassword } from '@/features/keys/password'
import { Problem } from '@/i18n/problem'
import { QrCode } from './QrCode'
import { emptyDraft, RecoverySteps } from './RecoverySteps'
import { useSession } from './session'
import { SetupKey } from './SetupKey'

export type Started = {
  enrollment: Enrollment
  /** New for a signup, or the recovered one. */
  accountKey: CryptoKey
}

type Props = Started & { action: string, back: () => void }

/** New password, recovery kit and authenticator, for a signup or a recovery. */
export function Enroll({ enrollment, accountKey, action, back }: Props) {
  const { t } = useTranslation('auth')
  const { username } = enrollment
  const { signedIn } = useSession()
  const finish = useFinishEnrollment()
  const [step, setStep] = useState<'password' | 'recovery' | 'code'>('password')
  const [password, setPassword] = useState('')
  const [draft, setDraft] = useState(emptyDraft)
  const [credentials, setCredentials] = useState<Awaited<ReturnType<typeof newCredentials>>>()

  if (step === 'password') return <FormScreen key={step} title={t('password')} action={t('continue')} back={back}
    submit={async () => {
      checkNewPassword(password)
      await checkGuessable(password, [username])
      // A kit made with another password would be locked wrongly.
      setDraft({ question: draft.question, answer: draft.answer })
      setStep('recovery')
    }}>
    {/* So password managers save both. */}
    <input hidden readOnly autoComplete="username" value={username} />
    <SecretField autoFocus name="password" label={t('newPassword')} autoComplete="new-password" minLength={12}
      value={password} onValueChange={setPassword} suggest={async () => setPassword(await suggestPassphrase())} />
  </FormScreen>

  if (step === 'recovery' || !credentials) return <RecoverySteps username={username} draft={draft} setDraft={setDraft}
    back={() => setStep('password')}
    prepare={async (kit, answer) => {
      if (answer.normalize('NFC').trim() === password.normalize('NFC').trim())
        throw new Problem('auth:sameAsPassword')
      // Before asking for a code, because a code expires while this runs.
      setCredentials(await newCredentials(password, kit, answer, accountKey))
    }}
    next={() => setStep('code')} />

  return <FormScreen key={step} title={t('authenticator')} action={action} back={() => setStep('recovery')}
    messages={{ 401: t('wrongEnrollmentCode'), 409: t('usernameTaken') }}
    submit={async ({ code }) => {
      const { data: signed } = await finish.mutateAsync({
        data: { enrollment_token: enrollment.enrollment_token, totp_code: code, client: 'web', ...credentials },
      })
      const raw = new Uint8Array(await crypto.subtle.exportKey('raw', accountKey))
      try {
        await signedIn(signed, await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['wrapKey', 'unwrapKey']))
      } finally {
        raw.fill(0)
      }
    }}>
    <QrCode uri={enrollment.totp_uri} />
    <SetupKey value={enrollment.totp_secret} />
    <CodeField />
  </FormScreen>
}
