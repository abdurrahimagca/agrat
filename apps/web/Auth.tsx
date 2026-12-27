import { useRef, useState, type ComponentProps } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useLogin, useStartRecovery, useStartSignup, type Enrollment } from '@agrat/api-client'
import { createAccountKey, unlockWithKit } from './account'
import { IconButton } from './components/Button'
import { CodeField, SecretField, TextField } from './components/Field'
import { Alert, Details, FormScreen } from './components/FormScreen'
import { Enroll } from './Enroll'
import { derivePassword } from './password'
import { deriveRecovery, groupKey, readKitFile, typedKit } from './recovery'
import { useSession } from './session'
import { canonicalUsername } from './stretch'
import { strings } from './strings'

type Started = { enrollment: Enrollment, accountKey: CryptoKey }

function useBack() {
  const navigate = useNavigate()
  return () => void navigate({ to: '/sign-in' })
}

function UsernameField(props: Partial<ComponentProps<typeof TextField>>) {
  return <TextField name="username" label={strings.username} autoComplete="username" autoCapitalize="none"
    spellCheck={false} pattern="\s*[A-Za-z0-9_]{3,32}\s*" hint={strings.errors.username} {...props} />
}

export function SignIn() {
  const { signedIn } = useSession()
  const login = useLogin()
  return <FormScreen title={strings.signIn} action={strings.signIn} messages={{ 401: strings.errors.signIn }}
    submit={async values => {
      const username = canonicalUsername(values.username)
      // Opening files will need the wrapping key too. Until then, let it go.
      const { passwordKey } = await derivePassword(username, values.password)
      const { data: signed } = await login.mutateAsync({
        data: { username, password_key: passwordKey, totp_code: values.code, client: 'web' },
      })
      await signedIn(signed)
    }}
    footer={<>
      <Link to="/sign-up">{strings.createAccount}</Link>
      <Link to="/recover">{strings.recoverAccount}</Link>
    </>}>
    <UsernameField autoFocus />
    <SecretField name="password" label={strings.password} autoComplete="current-password" />
    <CodeField />
  </FormScreen>
}

export function SignUp() {
  const { signedIn } = useSession()
  const back = useBack()
  const signup = useStartSignup()
  const [started, setStarted] = useState<Started>()
  const [invite, setInvite] = useState('')
  const [username, setUsername] = useState('')

  if (started) return <Enroll {...started} action={strings.createAccount} back={() => setStarted(undefined)}
    done={signedIn} />
  return <FormScreen title={strings.createAccount} action={strings.continue} back={back}
    messages={{ 401: strings.errors.invite, 409: strings.errors.usernameTaken }}
    submit={async () => {
      const { data: enrollment } = await signup.mutateAsync({
        data: { invite: invite.trim(), username: canonicalUsername(username) },
      })
      setStarted({ enrollment, accountKey: await createAccountKey() })
    }}>
    <TextField autoFocus name="invite" label={strings.invite} autoComplete="off" autoCapitalize="none"
      spellCheck={false} value={invite} onValueChange={setInvite} />
    <UsernameField value={username} onValueChange={setUsername} />
  </FormScreen>
}

export function Recover() {
  const { signedIn } = useSession()
  const back = useBack()
  const recovery = useStartRecovery()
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

  if (started) return <Enroll {...started} action={strings.recoverAccount} back={() => setStarted(undefined)}
    done={signedIn} />
  return <FormScreen title={strings.recoverAccount} action={strings.continue} back={back}
    messages={{ 401: strings.errors.recovery }}
    tools={<IconButton icon="openFile" label={strings.openKitFile} onClick={() => file.current?.click()} />}
    submit={async ({ answer }) => {
      const kit = typedKit(username, key)
      const derived = await deriveRecovery(kit, answer)
      const { data: enrollment } = await recovery.mutateAsync({
        data: { username: kit.username, recovery: derived.recovery },
      })
      if (!enrollment.locked_account_key) throw new Error(strings.errors.unknown)
      const accountKey = await unlockWithKit(kit, derived.wrappingKey, enrollment.locked_account_key)
      setStarted({ enrollment, accountKey })
    }}>
    <input ref={file} hidden type="file" aria-label={strings.kitFile} accept=".json,application/json" onChange={e => {
      void open(e.target.files?.[0])
      // So the same file can be chosen again.
      e.target.value = ''
    }} />
    {fileError && <Alert>{fileError}</Alert>}
    <UsernameField autoFocus value={username} onValueChange={setUsername} />
    <TextField name="key" label={strings.recoveryKey} autoComplete="off" autoCapitalize="none" spellCheck={false}
      value={key} onValueChange={setKey} />
    {question && <Details items={[[strings.secretQuestion, question]]} />}
    <SecretField name="answer" label={strings.secretAnswer} autoComplete="off" />
  </FormScreen>
}
