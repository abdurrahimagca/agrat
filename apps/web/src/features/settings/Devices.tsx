import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import { getListSessionsQueryKey, useEndSession, useListSessions } from '@agrat/api-client'
import { Alert } from '@/components/Alert'
import { IconButton } from '@/components/Button'

/** Where the account is signed in. */
export function Devices() {
  const { t } = useTranslation('settings')
  const client = useQueryClient()
  const refresh = () => client.invalidateQueries({ queryKey: getListSessionsQueryKey() })
  const devices = useListSessions()
  // It's gone already if another device ended it, so refresh either way.
  const end = useEndSession({ mutation: { onSettled: refresh } })

  return <>
    <h2>{t('devices')}</h2>
    {devices.isError && <Alert>{t('devicesFailed')}</Alert>}
    {end.isError && end.error.status !== 404 && <Alert>{t('signOutDeviceFailed')}</Alert>}
    <ul>
      {devices.data?.data.map(({ id, current, last_used_at }) => <li key={id}>
        <div>
          {t(current ? 'thisDevice' : 'otherDevice')}
          <div className="meta">{t('lastUsed', { date: new Date(last_used_at * 1000) })}</div>
        </div>
        {!current && <IconButton icon="signOut" label={t('signOutDevice')} disabled={end.isPending}
          onClick={() => end.mutate({ id })} />}
      </li>)}
    </ul>
  </>
}
