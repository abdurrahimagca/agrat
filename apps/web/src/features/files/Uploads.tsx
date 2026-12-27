import { useTranslation } from 'react-i18next'
import { IconButton } from '@/components/Button'
import type { Library } from './useLibrary'
import './Uploads.css'

/** Files the server doesn't have yet. */
export function Uploads({ library: { entries, sync, remove } }: { library: Library }) {
  const { t } = useTranslation('files')
  const uploads = entries.filter(entry => entry.uploading)
  if (!uploads.length) return null
  const stopped = sync.status === 'syncFailed' || sync.status === 'offline'
  return <ul className="uploads" aria-label={t('uploads')}>
    {uploads.map(({ id, name }) => {
      // Unknown after a reload, until the server is asked.
      const percent = sync.progress[id]
      return <li key={id} className={stopped ? 'stopped' : undefined}>
        <div>
          <span title={name}>{name}</span>
          <small>{percent === undefined ? t(stopped ? 'uploadStopped' : 'uploadWaiting')
            : t(stopped ? 'uploadStoppedAt' : 'uploadPercent', { percent })}</small>
        </div>
        {stopped && <IconButton icon="retry" label={t('resumeUpload', { name })} onClick={sync.manual} />}
        <IconButton icon="close" label={t('cancelUpload', { name })} onClick={() => void remove(id)} />
        <progress aria-label={name} max={100} value={percent ?? 0} />
      </li>
    })}
  </ul>
}
