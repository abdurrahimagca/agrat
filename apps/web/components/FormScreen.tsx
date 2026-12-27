import type { ReactNode } from 'react'
import { Form } from '@base-ui/react/form'
import { useMutation } from '@tanstack/react-query'
import { strings } from '../strings'
import { Button, IconButton } from './Button'

/** What to say for the API's status codes. Our own errors already have a message. */
type Messages = Record<number, string>

function describe(error: Error & { status?: number }, messages: Messages) {
  if (error instanceof TypeError) return strings.errors.offline
  if (error.status === undefined) return error.message || strings.errors.unknown
  if (error.status === 429) return strings.errors.tooManyTries
  return messages[error.status] ?? strings.errors.unknown
}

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
export function FormScreen({ title, action, submit, messages = {}, back, children, tools, footer }: Props) {
  const { mutate, isPending, error } = useMutation({ mutationFn: submit })
  return <main className="auth">
    <Form aria-busy={isPending} onFormSubmit={values => { if (!isPending) mutate(values as Record<string, string>) }}>
      <img src="/favicon.svg" alt={strings.name} />
      <div className="title">
        {back && <IconButton icon="back" label={strings.back} disabled={isPending} onClick={back} />}
        <h1>{title}</h1>
        {tools}
      </div>
      {children}
      {error && <Alert>{describe(error, messages)}</Alert>}
      <Button main type="submit" disabled={isPending}>{action}</Button>
      {footer}
    </Form>
  </main>
}

export function Alert({ children }: { children: ReactNode }) {
  return <p role="alert">{children}</p>
}

/** Names with their values, in a box. */
export function Details({ items }: { items: [name: string, value: string][] }) {
  return <dl>{items.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
}
