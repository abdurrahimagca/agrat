import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useOpenAccount } from '@/features/auth/device'
import { openAttachment } from './attachment'
import type { Entry } from './entries'

export function Attachment({ file }: { file: Entry }) {
  const account = useOpenAccount()!
  const { t } = useTranslation('files')
  const [data, setData] = useState<{ url: string, type: string, size: number, text?: string }>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let cancelled = false
    let url: string | undefined
    openAttachment(account, file.id).then(async blob => {
      const text = blob.type === 'text/plain' ? await blob.text() : undefined
      if (cancelled) return
      url = URL.createObjectURL(blob)
      setData({ url, type: blob.type, size: blob.size, text })
    }).catch(() => { if (!cancelled) setFailed(true) })
    return () => { cancelled = true; if (url) URL.revokeObjectURL(url) }
  }, [account, file.id])
  if (!data) return <div>{t(failed ? 'loadFailed' : 'loading')}</div>
  return <div className="attachment">
    <div className="meta">{t('bytes', { count: data.size })} · <a download={file.name} href={data.url}>{t('download')}</a></div>
    {data.type.startsWith('image/') ? <img alt={file.name} src={data.url} /> :
      data.type === 'application/pdf' ? <iframe title={file.name} src={data.url} /> :
      data.text !== undefined ? <pre>{data.text}</pre> : <p>{t('noPreview')}</p>}
  </div>
}
