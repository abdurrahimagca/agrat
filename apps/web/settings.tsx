import { useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { ChevronRight, LogOut } from 'lucide-react'
import {
  changePassword, deleteAccount, getListSessionsQueryKey, rotateRecovery, useEndSession, useListSessions,
} from '@agrat/api-client'
import { lockWithNewPassword, replaceKit } from './account'
import { Code, code, Form, Secret, text } from './form'
import { checkGuessable } from './passphrase'
import { derivePassword } from './password'
import { emptyDraft, RecoverySteps } from './RecoverySteps'
import { keepLockedKey, lockedKey, useSession } from './session'

const day = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })

function Devices() {
  const client = useQueryClient()
  const refresh = () => client.invalidateQueries({ queryKey: getListSessionsQueryKey() })
  const devices = useListSessions()
  // It's gone already if another device ended it, so refresh either way.
  const end = useEndSession({ mutation: { onSettled: refresh } })

  return <>
    <h2>Devices</h2>
    {devices.isError && <p role="alert">Couldn't load devices</p>}
    {end.isError && end.error.status !== 404 && <p role="alert">Couldn't sign it out</p>}
    <ul>
      {devices.data?.data.map(({ id, current, last_used_at }) => <li key={id}>
        <div>
          {current ? 'This device' : 'Other device'}
          <small>Last used {day.format(last_used_at * 1000)}</small>
        </div>
        {!current && <button aria-label="Sign out device" title="Sign out device" disabled={end.isPending}
          onClick={() => end.mutate({ id })}><LogOut /></button>}
      </li>)}
    </ul>
  </>
}

export function Settings() {
  return <section className="settings">
    <div>
      <Devices />
      <h2>Account</h2>
      <ul>
        <li><Link to="/settings/password">Change password<ChevronRight /></Link></li>
        <li><Link to="/settings/recovery-kit">Replace recovery kit<ChevronRight /></Link></li>
        <li><Link to="/settings/delete">Delete account<ChevronRight /></Link></li>
      </ul>
    </div>
  </section>
}

function useSettings() {
  const session = useSession()
  const navigate = useNavigate()
  return {
    username: session.data?.username ?? '',
    signedOut: session.signedOut,
    back: () => void navigate({ to: '/settings' }),
  }
}

// A wrong password usually fails on the device already.
const messages = { 401: 'Wrong password or code' }

function CurrentPassword({ username, autoFocus }: { username: string, autoFocus?: boolean }) {
  return <>
    <input hidden readOnly autoComplete="username" value={username} />
    <Secret autoFocus={autoFocus} label="Password" name="password" autoComplete="current-password" />
  </>
}

export function ChangePassword() {
  const { username, back } = useSettings()
  const [next, setNext] = useState('')
  return <Form title="Change password" action="Change password" back={back} messages={messages}
    submit={async data => {
      await checkGuessable(next, [username, 'agrat'])
      const keys = await lockWithNewPassword(username, text(data, 'password'), next, lockedKey())
      await changePassword({ ...keys, totp_code: code(data) })
      keepLockedKey(keys.locked_account_key)
      back()
    }}>
    <CurrentPassword autoFocus username={username} />
    <Secret label="New password" autoComplete="new-password" minLength={12} value={next}
      onChange={e => setNext(e.target.value)} suggest={setNext} />
    <Code />
  </Form>
}

export function ReplaceKit() {
  const { username, back } = useSettings()
  const [draft, setDraft] = useState(emptyDraft)
  const [confirming, setConfirming] = useState(false)
  const { kit, answer } = draft

  // Save the new kit first. Until the last step, the old one keeps working.
  if (!kit || !confirming) return <RecoverySteps username={username} draft={draft} setDraft={setDraft} back={back}
    next={() => setConfirming(true)} />
  return <Form title="Replace recovery kit" action="Replace kit" back={() => setConfirming(false)} messages={messages}
    submit={async data => {
      const password = text(data, 'password')
      const keys = await replaceKit(password, lockedKey(), kit, answer)
      await rotateRecovery({ ...keys, totp_code: code(data) })
      back()
    }}>
    <CurrentPassword autoFocus username={username} />
    <Code />
  </Form>
}

export function DeleteAccount() {
  const { username, back, signedOut } = useSettings()
  return <Form title="Delete account" action="Delete account" back={back} messages={messages}
    submit={async data => {
      const { passwordKey } = await derivePassword(username, text(data, 'password'))
      await deleteAccount({ password_key: passwordKey, totp_code: code(data) })
      await signedOut()
    }}>
    <CurrentPassword autoFocus username={username} />
    <Code />
  </Form>
}
