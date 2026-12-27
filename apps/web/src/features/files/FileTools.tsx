import { useTranslation } from 'react-i18next'
import { Toggle } from '@base-ui/react/toggle'
import { ToggleGroup } from '@base-ui/react/toggle-group'
import { useHealth } from '@agrat/api-client'
import { IconButton } from '@/components/Button'
import { Menu, MenuItem } from '@/components/Menu'
import { Popover } from '@/components/Popover'
import './FileTools.css'

const papers = ['Auto', 'White', 'Sepia', 'Black'] as const
export type Paper = typeof papers[number]

function Connection() {
  const { t } = useTranslation('files')
  const { isPending, isSuccess } = useHealth({ query: { retry: false } })
  return <>{t(isPending ? 'connecting' : isSuccess ? 'connected' : 'offline')}</>
}

type Props = {
  attachment: boolean
  drawing: boolean
  setDrawing: (drawing: boolean) => void
  /** Only books have a choice of paper. */
  paper?: Paper
  setPaper: (paper: Paper) => void
  close: () => void
}

/** At the top right of an open file. */
export function FileTools({ attachment, drawing, setDrawing, paper, setPaper, close }: Props) {
  const { t } = useTranslation('files')
  return <div className="tools">
    {!attachment && <IconButton icon="draw" label={t('draw')} aria-pressed={drawing} onClick={() => setDrawing(!drawing)} />}
    {paper && <Popover label={t('appearance')} trigger={<IconButton icon="appearance" label={t('appearance')} />}>
      <ToggleGroup className="papers" value={[paper]} onValueChange={([chosen]) => chosen && setPaper(chosen)}>
        {papers.map(color => <Toggle key={color} value={color} data-paper={color}>{t(`paper${color}`)}</Toggle>)}
      </ToggleGroup>
    </Popover>}
    <Menu title={<Connection />} trigger={<IconButton icon="more" label={t('more')} />}>
      <MenuItem onClick={close}>{t('closeFile')}</MenuItem>
    </Menu>
  </div>
}
