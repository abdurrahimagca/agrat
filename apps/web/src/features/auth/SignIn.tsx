import { useTranslation } from 'react-i18next'
import { Link } from '@tanstack/react-router'
import { useLogin } from '@agrat/api-client'
import { CodeField } from '@/components/CodeField'
import { FormScreen } from '@/components/FormScreen'
import { LanguageMenu } from '@/components/LanguageMenu'
import { SecretField } from '@/components/SecretField'
import { derivePassword } from '@/features/keys/password'
import { canonicalUsername } from '@/features/keys/stretch'
import { useSession } from './session'
import { UsernameField } from './UsernameField'

export function SignIn() {
  const { t } = useTranslation('auth')
  const { signedIn } = useSession()
  const login = useLogin()
  return <FormScreen title={t('signIn')} action={t('signIn')} messages={{ 401: t('wrongSignIn') }}
    tools={<LanguageMenu />}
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
      <Link className="button" to="/sign-up">{t('createAccount')}</Link>
      <Link className="button" to="/recover">{t('recoverAccount')}</Link>
    </>}>
    <UsernameField autoFocus />
    <SecretField name="password" label={t('password')} autoComplete="current-password" />
    <CodeField />
  </FormScreen>
}
