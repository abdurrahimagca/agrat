import type { ComponentProps, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Field } from '@base-ui/react/field'
import './field.css'

export type TextFieldProps = Omit<ComponentProps<typeof Field.Control>, 'name' | 'children'> & {
  /** What the form's submit function gets it as. */
  name: string
  label: string
  /** Shown when `pattern` doesn't match. */
  hint?: string
  /** Icon buttons inside the field. */
  children?: ReactNode
}

export function TextField({ name, label, hint, children, ...input }: TextFieldProps) {
  const { t } = useTranslation()
  return <Field.Root className="field" name={name}>
    <Field.Label>{label}</Field.Label>
    <div className="control">
      <Field.Control required {...input} />
      {children}
    </div>
    <Field.Error match="valueMissing">{t('required')}</Field.Error>
    <Field.Error match="patternMismatch">{hint}</Field.Error>
    <Field.Error match="tooShort">{t('tooShort', { length: input.minLength ?? 0 })}</Field.Error>
  </Field.Root>
}
