import { useState, type ComponentProps, type ReactNode } from 'react'
import { Field } from '@base-ui/react/field'
import { OTPField } from '@base-ui/react/otp-field'
import { strings } from '../strings'
import { IconButton } from './Button'

type TextFieldProps = Omit<ComponentProps<typeof Field.Control>, 'name' | 'children'> & {
  /** What the form's submit function gets it as. */
  name: string
  label: string
  /** Shown when `pattern` doesn't match. */
  hint?: string
  /** Icon buttons inside the field. */
  children?: ReactNode
}

export function TextField({ name, label, hint, children, ...input }: TextFieldProps) {
  return <Field.Root className="field" name={name}>
    <Field.Label>{label}</Field.Label>
    <div className="control">
      <Field.Control required {...input} />
      {children}
    </div>
    <Field.Error match="valueMissing">{strings.errors.required}</Field.Error>
    <Field.Error match="patternMismatch">{hint}</Field.Error>
    <Field.Error match="tooShort">{strings.errors.tooShort(input.minLength)}</Field.Error>
  </Field.Root>
}

type SecretFieldProps = Omit<TextFieldProps, 'children' | 'type'> & {
  /** Adds a button that fills in a suggestion. */
  suggest?: () => Promise<void>
}

export function SecretField({ suggest, ...input }: SecretFieldProps) {
  const [shown, setShown] = useState(false)
  return <TextField autoCapitalize="none" spellCheck={false} {...input} type={shown ? 'text' : 'password'}>
    {suggest && <IconButton icon="dice" label={strings.suggestPassphrase} onClick={() =>
      // Without a connection the word list may not load. Typing still works.
      suggest().then(() => setShown(true), () => {})} />}
    <IconButton icon={shown ? 'hide' : 'show'} label={shown ? strings.hide(input.label) : strings.show(input.label)}
      onClick={() => setShown(!shown)} />
  </TextField>
}

const codeLength = 6

/** The code from an authenticator app. */
export function CodeField() {
  return <Field.Root className="field" name="code">
    <Field.Label>{strings.code}</Field.Label>
    <OTPField.Root className="code" length={codeLength} required>
      {Array.from({ length: codeLength }, (_, i) =>
        <OTPField.Input key={i} aria-label={i ? strings.digit(i + 1, codeLength) : undefined} />)}
    </OTPField.Root>
    <Field.Error match="valueMissing">{strings.errors.required}</Field.Error>
    <Field.Error match="tooShort">{strings.errors.code}</Field.Error>
    <Field.Error match="patternMismatch">{strings.errors.code}</Field.Error>
  </Field.Root>
}
