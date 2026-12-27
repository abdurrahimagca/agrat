import { useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import {
  getListSessionsQueryKey, useChangePassword, useDeleteAccount, useEndSession, useListSessions, useRotateRecovery,
} from '@agrat/api-client'
import { lockWithNewPassword, replaceKit } from './account'
import { IconButton } from './components/Button'
import { CodeField, SecretField } from './components/Field'
import { Alert, FormScreen } from './components/FormScreen'
import { Icon } from './components/icons'
import { checkGuessable, suggestPassphrase } from './passphrase'
import { derivePassword } from './password'
import { emptyDraft, RecoverySteps } from './RecoverySteps'
import { keepLockedKey, lockedKey, useSession } from './session'
import { strings } from './strings'

const day = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })

function Devices() {
  const client = useQueryClient()
  const refresh = () => client.invalidateQueries({ queryKey: getListSessionsQueryKey() })
  const devices = useListSessions()
  // It's gone already if another device ended it, so refresh either way.
  const end = useEndSession({ mutation: { onSettled: refresh } })

  return <>
    <h2>{strings.devices}</h2>
    {devices.isError && <Alert>{strings.errors.devices}</Alert>}
    {end.isError && end.error.status !== 404 && <Alert>{strings.errors.signOutDevice}</Alert>}
    <ul>
      {devices.data?.data.map(({ id, current, last_used_at }) => <li key={id}>
        <div>
          {current ? strings.thisDevice : strings.otherDevice}
          <div className="meta">{strings.lastUsed(day.format(last_used_at * 1000))}</div>
        </div>
        {!current && <IconButton icon="signOut" label={strings.signOutDevice} disabled={end.isPending}
          onClick={() => end.mutate({ id })} />}
      </li>)}
    </ul>
  </>
}

export function Settings() {
  return <section className="settings">
    <div>
      <Devices />
      <h2>{strings.account}</h2>
      <ul>
        <li><Link to="/settings/password">{strings.changePassword}<Icon name="forward" /></Link></li>
        <li><Link to="/settings/recovery-kit">{strings.replaceKit}<Icon name="forward" /></Link></li>
        <li><Link to="/settings/delete">{strings.deleteAccount}<Icon name="forward" /></Link></li>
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
const messages = { 401: strings.errors.passwordOrCode }

function CurrentPassword({ username }: { username: string }) {
  return <>
    <input hidden readOnly autoComplete="username" value={username} />
    <SecretField autoFocus name="password" label={strings.password} autoComplete="current-password" />
  </>
}

export function ChangePassword() {
  const { username, back } = useSettings()
  const change = useChangePassword()
  const [next, setNext] = useState('')
  return <FormScreen title={strings.changePassword} action={strings.changePassword} back={back} messages={messages}
    submit={async ({ password, code }) => {
      await checkGuessable(next, [username, strings.name])
      const keys = await lockWithNewPassword(username, password, next, lockedKey())
      await change.mutateAsync({ data: { ...keys, totp_code: code } })
      keepLockedKey(keys.locked_account_key)
      back()
    }}>
    <CurrentPassword username={username} />
    <SecretField name="next" label={strings.newPassword} autoComplete="new-password" minLength={12} value={next}
      onValueChange={setNext} suggest={async () => setNext(await suggestPassphrase())} />
    <CodeField />
  </FormScreen>
}

export function ReplaceKit() {
  const { username, back } = useSettings()
  const rotate = useRotateRecovery()
  const [draft, setDraft] = useState(emptyDraft)
  const [confirming, setConfirming] = useState(false)
  const { kit, answer } = draft

  // Save the new kit first. Until the last step, the old one keeps working.
  if (!kit || !confirming) return <RecoverySteps username={username} draft={draft} setDraft={setDraft} back={back}
    next={() => setConfirming(true)} />
  return <FormScreen title={strings.replaceKit} action={strings.replaceKit} back={() => setConfirming(false)}
    messages={messages}
    submit={async ({ password, code }) => {
      const keys = await replaceKit(password, lockedKey(), kit, answer)
      await rotate.mutateAsync({ data: { ...keys, totp_code: code } })
      back()
    }}>
    <CurrentPassword username={username} />
    <CodeField />
  </FormScreen>
}

export function DeleteAccount() {
  const { username, back, signedOut } = useSettings()
  const remove = useDeleteAccount()
  return <FormScreen title={strings.deleteAccount} action={strings.deleteAccount} back={back} messages={messages}
    submit={async ({ password, code }) => {
      const { passwordKey } = await derivePassword(username, password)
      await remove.mutateAsync({ data: { password_key: passwordKey, totp_code: code } })
      await signedOut()
    }}>
    <CurrentPassword username={username} />
    <CodeField />
  </FormScreen>
}
