import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from '@tanstack/react-router'
import { useHealth } from '@agrat/api-client'
import { IconButton } from '@/components/Button'
import { Menu, MenuItem } from '@/components/Menu'
import type { Entry } from './entries'
import { EntryItems } from './EntryActions'
import './FileTools.css'

function Connection() {
  const { t } = useTranslation('files')
  const { isPending, isSuccess } = useHealth({ query: { retry: false } })
  return <>{t(isPending ? 'connecting' : isSuccess ? 'connected' : 'offline')}</>
}

type Props = {
  file: Entry
  /** Buttons before the menu. */
  children?: ReactNode
  /** At the top of the menu. */
  items?: ReactNode
}

/** At the top right of an open file. */
export function FileTools({ file, children, items }: Props) {
  const { t } = useTranslation('files')
  const navigate = useNavigate()
  return <div className="tools">
    {children}
    <Menu title={<Connection />} trigger={<IconButton icon="more" label={t('more')} />}>
      {items}
      <EntryItems entry={file} />
      <MenuItem icon="close" onClick={() => void navigate({ to: '/' })}>{t('closeFile')}</MenuItem>
    </Menu>
  </div>
}
