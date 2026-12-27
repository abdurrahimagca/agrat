import { useTranslation } from 'react-i18next'
import type { OpenAccount } from '@/features/auth/device'
import { openAttachment } from './attachment'
import type { Entry } from './entries'
import { useOpened } from './useOpened'

async function open(account: OpenAccount, id: string) {
  const blob = await openAttachment(account, id)
  const text = blob.type === 'text/plain' ? await blob.text() : undefined
  return { url: URL.createObjectURL(blob), type: blob.type, size: blob.size, text }
}
const release = ({ url }: { url: string }) => URL.revokeObjectURL(url)

export function Attachment({ file }: { file: Entry }) {
  const { t } = useTranslation('files')
  const { opened, failed } = useOpened(file.id, open, release)
  if (!opened) return <div>{t(failed ? 'loadFailed' : 'loading')}</div>
  const { url, type, size, text } = opened
  return <div className="attachment">
    <div className="meta">{t('bytes', { count: size })} · <a download={file.name} href={url}>{t('download')}</a></div>
    {type.startsWith('image/') ? <img alt={file.name} src={url} /> :
      text !== undefined ? <pre>{text}</pre> : <p>{t('noPreview')}</p>}
  </div>
}
