import { useTranslation } from 'react-i18next'
import { IconButton } from '@/components/Button'
import { removeEntry, useEntries, useLibrary } from './library'
import { syncNow } from './syncing'
import './Uploads.css'

/** Files the server doesn't have yet. */
export function Uploads() {
  const { t } = useTranslation('files')
  const { status, progress } = useLibrary()
  const uploads = useEntries().filter(entry => entry.uploading)
  if (!uploads.length) return null
  const stopped = status === 'syncFailed' || status === 'offline'
  return <ul className="uploads" aria-label={t('uploads')}>
    {uploads.map(({ id, name }) => {
      // Unknown after a reload, until the server is asked.
      const percent = progress[id]
      return <li key={id} className={stopped ? 'stopped' : undefined}>
        <div>
          <span title={name}>{name}</span>
          <small>{percent === undefined ? t(stopped ? 'uploadStopped' : 'uploadWaiting')
            : t(stopped ? 'uploadStoppedAt' : 'uploadPercent', { percent })}</small>
        </div>
        {stopped && <IconButton icon="retry" label={t('resumeUpload', { name })} onClick={syncNow} />}
        <IconButton icon="close" label={t('cancelUpload', { name })} onClick={() => void removeEntry(id)} />
        <progress aria-label={name} max={100} value={percent ?? 0} />
      </li>
    })}
  </ul>
}
