import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { IconButton } from './Button'
import { TextField, type TextFieldProps } from './TextField'

type Props = Omit<TextFieldProps, 'children' | 'type'> & {
  /** Adds a button that fills in a suggestion. */
  suggest?: () => Promise<void>
}

export function SecretField({ suggest, ...input }: Props) {
  const { t } = useTranslation()
  const [shown, setShown] = useState(false)
  const { label } = input
  return <TextField autoCapitalize="none" spellCheck={false} {...input} type={shown ? 'text' : 'password'}>
    {suggest && <IconButton icon="dice" label={t('suggestPassphrase')} onClick={() =>
      // Without a connection the word list may not load. Typing still works.
      suggest().then(() => setShown(true), () => {})} />}
    <IconButton icon={shown ? 'hide' : 'show'} label={t(shown ? 'hide' : 'show', { label })}
      onClick={() => setShown(!shown)} />
  </TextField>
}
