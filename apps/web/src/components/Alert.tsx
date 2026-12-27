import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Problem } from '@/i18n/problem'
import './Alert.css'

export function Alert({ children }: { children: ReactNode }) {
  return <p role="alert">{children}</p>
}

/** What to say for the API's status codes. */
export type Messages = Record<number, string>

type Props = { error: Error & { status?: number }, messages?: Messages }

export function ErrorAlert({ error, messages = {} }: Props) {
  const { t, i18n } = useTranslation()

  function text() {
    if (error instanceof Problem) return i18n.t(error.message)
    // What fetch throws without a connection.
    if (error instanceof TypeError) return t('serverUnreachable')
    if (error.status === 429) return t('tooManyTries')
    return messages[error.status ?? 0] ?? t('somethingWrong')
  }

  return <Alert>{text()}</Alert>
}
