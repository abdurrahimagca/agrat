import { useTranslation } from 'react-i18next'
import { Outlet } from '@tanstack/react-router'
import { Alert } from '@/components/Alert'
import { Button } from '@/components/Button'
import { useSession } from '@/features/auth/session'
import './Root.css'

/** Waits until it's known whether someone is signed in. */
export function Root() {
  const { t } = useTranslation('app')
  const { data, isPending, isFetching, refetch } = useSession()
  // Losing the connection later keeps the last answer.
  if (data !== undefined) return <Outlet />
  if (isPending) return null
  return <main>
    <div className="offline">
      <Alert>{t('serverUnreachable')}</Alert>
      <Button main disabled={isFetching} onClick={() => refetch()}>{t('tryAgain')}</Button>
    </div>
  </main>
}
