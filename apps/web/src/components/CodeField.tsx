import { useTranslation } from 'react-i18next'
import { Field } from '@base-ui/react/field'
import { OTPField } from '@base-ui/react/otp-field'
import './field.css'

const total = 6

/** The code from an authenticator app. */
export function CodeField() {
  const { t } = useTranslation()
  return <Field.Root className="field" name="code">
    <Field.Label>{t('code')}</Field.Label>
    <OTPField.Root className="code" length={total} required>
      {Array.from({ length: total }, (_, i) =>
        <OTPField.Input key={i} aria-label={i ? t('digit', { number: i + 1, total }) : undefined} />)}
    </OTPField.Root>
    <Field.Error match="valueMissing">{t('required')}</Field.Error>
    <Field.Error match="tooShort">{t('codeIncomplete')}</Field.Error>
    <Field.Error match="patternMismatch">{t('codeIncomplete')}</Field.Error>
  </Field.Root>
}
