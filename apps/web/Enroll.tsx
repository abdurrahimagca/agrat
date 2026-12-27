import { useState } from 'react'
import { encode } from 'uqr'
import { useFinishEnrollment, type Enrollment, type SignedIn } from '@agrat/api-client'
import { newCredentials } from './account'
import { IconButton } from './components/Button'
import { CodeField, SecretField, TextField } from './components/Field'
import { FormScreen } from './components/FormScreen'
import { checkGuessable, suggestPassphrase } from './passphrase'
import { checkNewPassword } from './password'
import { groupKey } from './recovery'
import { emptyDraft, RecoverySteps } from './RecoverySteps'
import { strings } from './strings'

function QrCode({ uri }: { uri: string }) {
  // Phone cameras want light around the code.
  const { size, data } = encode(uri, { border: 4 })
  const path = data.flatMap((row, y) => row.map((dark, x) => dark ? `M${x} ${y}h1v1h-1z` : '')).join('')
  // On a phone there's no second screen to scan from, so it's also a link.
  return <a className="qr" href={uri} aria-label={strings.openAuthenticator}>
    <svg viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" aria-hidden="true"><path d={path} /></svg>
  </a>
}

function CopyButton({ label, value }: { label: string, value: string }) {
  const [copied, setCopied] = useState(false)
  return <IconButton icon={copied ? 'check' : 'copy'} label={copied ? strings.copied : label} onClick={async () => {
    await navigator.clipboard.writeText(value)
    setCopied(true)
  }} />
}

type Props = {
  enrollment: Enrollment
  /** New for a signup, or the recovered one. */
  accountKey: CryptoKey
  action: string
  back: () => void
  done: (signed: SignedIn) => Promise<void>
}

/** New password, recovery kit and authenticator, for a signup or a recovery. */
export function Enroll({ enrollment, accountKey, action, back, done }: Props) {
  const { username } = enrollment
  const finish = useFinishEnrollment()
  const [step, setStep] = useState<'password' | 'recovery' | 'code'>('password')
  const [password, setPassword] = useState('')
  const [draft, setDraft] = useState(emptyDraft)
  const [credentials, setCredentials] = useState<Awaited<ReturnType<typeof newCredentials>>>()

  if (step === 'password') return <FormScreen key={step} title={strings.password} action={strings.continue} back={back}
    submit={async () => {
      checkNewPassword(password)
      await checkGuessable(password, [username, strings.name])
      // A kit made with another password would be locked wrongly.
      setDraft({ question: draft.question, answer: draft.answer })
      setStep('recovery')
    }}>
    {/* So password managers save both. */}
    <input hidden readOnly autoComplete="username" value={username} />
    <SecretField autoFocus name="password" label={strings.newPassword} autoComplete="new-password" minLength={12}
      value={password} onValueChange={setPassword} suggest={async () => setPassword(await suggestPassphrase())} />
  </FormScreen>

  if (step === 'recovery' || !credentials) return <RecoverySteps username={username} draft={draft} setDraft={setDraft}
    back={() => setStep('password')}
    prepare={async (kit, answer) => {
      if (answer.normalize('NFC').trim() === password.normalize('NFC').trim())
        throw new Error(strings.errors.sameAsPassword)
      // Before asking for a code, because a code expires while this runs.
      setCredentials(await newCredentials(password, kit, answer, accountKey))
    }}
    next={() => setStep('code')} />

  return <FormScreen key={step} title={strings.authenticator} action={action} back={() => setStep('recovery')}
    messages={{ 401: strings.errors.enrollmentCode, 409: strings.errors.usernameTaken }}
    submit={async ({ code }) => {
      const { data: signed } = await finish.mutateAsync({
        data: { enrollment_token: enrollment.enrollment_token, totp_code: code, client: 'web', ...credentials },
      })
      await done(signed)
    }}>
    <QrCode uri={enrollment.totp_uri} />
    <TextField name="setup" label={strings.setupKey} readOnly value={groupKey(enrollment.totp_secret)}>
      <CopyButton label={strings.copySetupKey} value={enrollment.totp_secret} />
    </TextField>
    <CodeField />
  </FormScreen>
}
