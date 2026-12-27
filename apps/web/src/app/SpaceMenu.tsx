import { useTranslation } from 'react-i18next'
import { Link } from '@tanstack/react-router'
import { Alert } from '@/components/Alert'
import { Button } from '@/components/Button'
import { Icon } from '@/components/Icon'
import { Menu, MenuItem, MenuLink } from '@/components/Menu'
import { useSession, useSignOut } from '@/features/auth/session'

export function SpaceMenu({ onLeave }: { onLeave: () => void }) {
  const { t } = useTranslation(['app', 'auth'])
  const { data: session } = useSession()
  const signOut = useSignOut()
  return <Menu title={session?.username}
    trigger={<Button className="space" aria-label={t('spaceMenu')}>{t('space')}<Icon small name="down" /></Button>}>
    <MenuLink icon="settings" link={<Link to="/settings" />} onClick={onLeave}>{t('settings')}</MenuLink>
    <MenuItem icon="signOut" keepOpen disabled={signOut.isPending} onClick={() => signOut.mutate()}>
      {t('auth:signOut')}
    </MenuItem>
    {signOut.isError && <Alert>{t('auth:signOutFailed')}</Alert>}
  </Menu>
}
