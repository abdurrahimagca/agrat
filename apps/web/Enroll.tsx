import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { encode } from 'uqr'
import { finishEnrollment, type Enrollment, type SignedIn } from '@agrat/api-client'
import { newCredentials } from './account'
import { Code, code, Field, Form, Secret } from './form'
import { checkGuessable } from './passphrase'
import { checkNewPassword } from './password'
import { groupKey } from './recovery'
import { emptyDraft, RecoverySteps } from './RecoverySteps'

function QrCode({ uri }: { uri: string }) {
  // Phone cameras want light around the code.
  const { size, data } = encode(uri, { border: 4 })
  const path = data.flatMap((row, y) => row.map((dark, x) => dark ? `M${x} ${y}h1v1h-1z` : '')).join('')
  // On a phone there's no second screen to scan from, so it's also a link.
  return <a className="qr" href={uri} aria-label="Open in an authenticator app">
    <svg viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" aria-hidden="true"><path d={path} /></svg>
  </a>
}

function CopyButton({ label, value }: { label: string, value: string }) {
  const [copied, setCopied] = useState(false)
  return <button type="button" aria-label={copied ? 'Copied' : label} title={label} onClick={async () => {
    await navigator.clipboard.writeText(value)
    setCopied(true)
  }}>{copied ? <Check /> : <Copy />}</button>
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
  const [step, setStep] = useState<'password' | 'recovery' | 'code'>('password')
  const [password, setPassword] = useState('')
  const [draft, setDraft] = useState(emptyDraft)
  const [credentials, setCredentials] = useState<Awaited<ReturnType<typeof newCredentials>>>()

  if (step === 'password') return <Form key={step} title="Password" action="Continue" back={back}
    submit={async () => {
      checkNewPassword(password)
      await checkGuessable(password, [username, 'agrat'])
      // A kit made with another password would be locked wrongly.
      setDraft({ question: draft.question, answer: draft.answer })
      setStep('recovery')
    }}>
    {/* So password managers save both. */}
    <input hidden readOnly autoComplete="username" value={username} />
    <Secret autoFocus label="New password" autoComplete="new-password" minLength={12} value={password}
      onChange={e => setPassword(e.target.value)} suggest={setPassword} />
  </Form>

  if (step === 'recovery' || !credentials) return <RecoverySteps username={username} draft={draft} setDraft={setDraft}
    back={() => setStep('password')}
    prepare={async (kit, answer) => {
      if (answer.normalize('NFC').trim() === password.normalize('NFC').trim())
        throw new Error('Use something other than your password')
      // Before asking for a code, because a code expires while this runs.
      setCredentials(await newCredentials(password, kit, answer, accountKey))
    }}
    next={() => setStep('code')} />

  return <Form key={step} title="Authenticator" action={action} back={() => setStep('recovery')}
    messages={{ 401: 'Wrong code, or more than 15 minutes passed', 409: 'Username taken' }}
    submit={async data => {
      const { data: signed } = await finishEnrollment({
        enrollment_token: enrollment.enrollment_token,
        totp_code: code(data),
        client: 'web',
        ...credentials,
      })
      await done(signed)
    }}>
    <QrCode uri={enrollment.totp_uri} />
    <Field label="Setup key" readOnly value={groupKey(enrollment.totp_secret)}>
      <CopyButton label="Copy setup key" value={enrollment.totp_secret} />
    </Field>
    <Code />
  </Form>
}
