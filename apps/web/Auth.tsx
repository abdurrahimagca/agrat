import { useRef, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { FileUp } from 'lucide-react'
import { login, startRecovery, startSignup, type Enrollment } from '@agrat/api-client'
import { createAccountKey, unlockWithKit } from './account'
import { Enroll } from './Enroll'
import { Code, code, Field, Form, Secret, text, Username } from './form'
import { derivePassword } from './password'
import { deriveRecovery, groupKey, readKitFile, typedKit } from './recovery'
import { useSession } from './session'
import { canonicalUsername } from './stretch'

type Started = { enrollment: Enrollment, accountKey: CryptoKey }

function useBack() {
  const navigate = useNavigate()
  return () => void navigate({ to: '/sign-in' })
}

export function SignIn() {
  const { signedIn } = useSession()
  return <Form title="Sign in" action="Sign in" messages={{ 401: 'Wrong username, password or code' }}
    submit={async data => {
      const username = canonicalUsername(text(data, 'username'))
      // Opening files will need the wrapping key too. Until then, let it go.
      const { passwordKey } = await derivePassword(username, text(data, 'password'))
      const { data: signed } = await login({
        username,
        password_key: passwordKey,
        totp_code: code(data),
        client: 'web',
      })
      await signedIn(signed)
    }}
    footer={<>
      <Link to="/sign-up">Create account</Link>
      <Link to="/recover">Recover account</Link>
    </>}>
    <Username autoFocus />
    <Secret label="Password" name="password" autoComplete="current-password" />
    <Code />
  </Form>
}

export function SignUp() {
  const { signedIn } = useSession()
  const back = useBack()
  const [started, setStarted] = useState<Started>()
  const [invite, setInvite] = useState('')
  const [username, setUsername] = useState('')

  if (started) return <Enroll {...started} action="Create account" back={() => setStarted(undefined)} done={signedIn} />
  return <Form title="Create account" action="Continue" back={back}
    messages={{ 401: 'Invite is wrong, used or expired', 409: 'Username taken' }}
    submit={async () => {
      const { data: enrollment } = await startSignup({
        invite: invite.trim(),
        username: canonicalUsername(username),
      })
      setStarted({ enrollment, accountKey: await createAccountKey() })
    }}>
    <Field autoFocus label="Invite" autoComplete="off" autoCapitalize="none" spellCheck={false} value={invite}
      onChange={e => setInvite(e.target.value)} />
    <Username value={username} onChange={e => setUsername(e.target.value)} />
  </Form>
}

export function Recover() {
  const { signedIn } = useSession()
  const back = useBack()
  const [started, setStarted] = useState<Started>()
  const [username, setUsername] = useState('')
  const [key, setKey] = useState('')
  const [question, setQuestion] = useState('')
  const [fileError, setFileError] = useState<string>()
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
      setFileError((error as Error).message)
    }
  }

  if (started) return <Enroll {...started} action="Recover account" back={() => setStarted(undefined)} done={signedIn} />
  return <Form title="Recover account" action="Continue" back={back}
    messages={{ 401: 'Wrong username, recovery key or answer' }}
    tools={<button type="button" aria-label="Open kit file" title="Open kit file"
      onClick={() => file.current?.click()}><FileUp /></button>}
    submit={async data => {
      const kit = typedKit(username, key)
      const { recovery, wrappingKey } = await deriveRecovery(kit, text(data, 'answer'))
      const { data: enrollment } = await startRecovery({ username: kit.username, recovery })
      if (!enrollment.locked_account_key) throw new Error('Something went wrong')
      setStarted({ enrollment, accountKey: await unlockWithKit(kit, wrappingKey, enrollment.locked_account_key) })
    }}>
    <input ref={file} hidden type="file" aria-label="Kit file" accept=".json,application/json" onChange={e => {
      open(e.target.files?.[0])
      // So the same file can be chosen again.
      e.target.value = ''
    }} />
    {fileError && <p role="alert">{fileError}</p>}
    <Username autoFocus value={username} onChange={e => setUsername(e.target.value)} />
    <Field label="Recovery key" autoComplete="off" autoCapitalize="none" spellCheck={false} value={key}
      onChange={e => setKey(e.target.value)} />
    {question && <dl><dt>Secret question</dt><dd>{question}</dd></dl>}
    <Secret label="Secret answer" name="answer" autoComplete="off" />
  </Form>
}
