import { useTranslation } from 'react-i18next'
import { IconButton } from '@/components/Button'
import { Menu, MenuItem } from '@/components/Menu'
import { insertDivider, toggle, toggleKind } from './commands'
import type { Editor } from './editor'
import type { Kind, MarkName } from './schema'

const marks: MarkName[] = ['bold', 'italic', 'highlight']
const kinds: Kind[] = ['text', 'heading', 'subheading', 'bullet', 'number', 'task']

type Props = { editor: Editor, onMenu: (open: boolean) => void }

/** Above selected text. */
export function Toolbar({ editor, onMenu, active }: Props & { active: MarkName[] }) {
  const { t } = useTranslation('notes')
  // Pressing a button must not take the selection away.
  return <div role="toolbar" aria-label={t('selection')} onMouseDown={event => event.preventDefault()}>
    {marks.map(name => <IconButton key={name} icon={name} label={t(name)} aria-pressed={active.includes(name)}
      onClick={() => editor.run(toggle(name))} />)}
    <Menu onOpenChange={onMenu} trigger={<IconButton icon="more" label={t('format')} />}>
      <MenuItem icon="code" onClick={() => editor.run(toggle('code'))}>{t('code')}</MenuItem>
      {kinds.map(kind => <MenuItem key={kind} icon={kind} onClick={() => editor.run(toggleKind(kind))}>{t(kind)}</MenuItem>)}
    </Menu>
  </div>
}

/** Beside an empty line. */
export function Insert({ editor, onMenu }: Props) {
  const { t } = useTranslation('notes')
  return <Menu onOpenChange={onMenu} trigger={<IconButton icon="plus" label={t('insert')} />}>
    {(['heading', 'task', 'bullet', 'number'] as const).map(kind =>
      <MenuItem key={kind} icon={kind} onClick={() => editor.run(toggleKind(kind))}>{t(kind)}</MenuItem>)}
    <MenuItem icon="divider" onClick={() => editor.run(insertDivider)}>{t('divider')}</MenuItem>
  </Menu>
}
