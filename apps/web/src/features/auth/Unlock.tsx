import type { CurrentSession } from '@agrat/api-client'
import { useTranslation } from 'react-i18next'
import { FormScreen } from '@/components/FormScreen'
import { SecretField } from '@/components/SecretField'
import { Button } from '@/components/Button'
import { ErrorAlert } from '@/components/Alert'
import { unlockFiles } from '@/features/keys/file'
import { derivePassword } from '@/features/keys/password'
import { Problem } from '@/i18n/problem'
import { lockedKey, openAccount, remembered } from './device'
import { useSignOut } from './session'

export function Unlock({ session }: { session: CurrentSession & { offline: boolean } }) {
  const { t } = useTranslation(['auth', 'files'])
  const logout = useSignOut()
  const matches = () => {
    const saved = remembered()
    return saved?.session_id === session.session_id && saved.user_id === session.user_id
      && saved.account_key_version === session.account_key_version
  }
  const leave = <Button type="button" disabled={logout.isPending} onClick={() => logout.mutate()}>{t('signOut')}</Button>
  if (!matches()) return <main><div className="offline">{t('signInAgain')}{leave}</div></main>
  return <FormScreen title={t('unlockFiles')} action={t('unlock')}
    submit={async ({ password }) => {
      const { wrappingKey } = await derivePassword(session.username, password)
      const locked = lockedKey()
      const account = await unlockFiles(session.username, wrappingKey, locked).catch(() => {
        throw new Problem('keys:wrongPassword')
      })
      if (!matches()) throw new Problem('auth:signInAgain')
      openAccount(session, account.key)
    }}
    footer={session.offline ? <div className="meta">{t('files:offline')}</div> : <>
      {leave}
      {logout.error && <ErrorAlert error={logout.error} />}
    </>}>
    <div>{session.username}</div>
    <input hidden readOnly autoComplete="username" value={session.username} />
    <SecretField autoFocus name="password" label={t('password')} autoComplete="current-password" />
  </FormScreen>
}
