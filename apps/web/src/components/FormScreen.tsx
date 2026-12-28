import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Form } from '@base-ui/react/form'
import { useMutation } from '@tanstack/react-query'
import { Alert, ErrorAlert, type Messages } from './Alert'
import { Button, IconButton } from './Button'
import './FormScreen.css'

/** Missing when the browser runs without a JIT, like Cromite does unless a site is allowed. */
const noWebAssembly = typeof WebAssembly === 'undefined'

type Props = {
  title: string
  /** The main button. */
  action: string
  /** Gets the fields by name. */
  submit: (values: Record<string, string>) => Promise<void>
  messages?: Messages
  back?: () => void
  children: ReactNode
  /** Beside the title. */
  tools?: ReactNode
  /** Under the main button. */
  footer?: ReactNode
}

/** A full screen with one question and one main button. */
export function FormScreen({ title, action, submit, messages, back, children, tools, footer }: Props) {
  const { t } = useTranslation()
  const { mutate, isPending, error } = useMutation({ mutationFn: submit })
  return <main className="form-screen">
    <Form aria-busy={isPending} onFormSubmit={values => { if (!isPending) mutate(values as Record<string, string>) }}>
      <img src="/favicon.svg" alt="agrat" />
      <div className="title">
        {back && <IconButton icon="back" label={t('back')} disabled={isPending} onClick={back} />}
        <h1>{title}</h1>
        {tools}
      </div>
      {noWebAssembly && <Alert>{t('noWebAssembly')}</Alert>}
      {children}
      {error && <ErrorAlert error={error} messages={messages} />}
      <Button main type="submit" disabled={isPending}>{action}</Button>
      {footer}
    </Form>
  </main>
}
