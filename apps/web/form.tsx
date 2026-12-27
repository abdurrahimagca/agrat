import { useId, useState, type ComponentProps, type FormEvent, type ReactNode } from 'react'
import { useMutation } from '@tanstack/react-query'
import { ArrowLeft, Dices, Eye, EyeOff } from 'lucide-react'
import { suggestPassphrase } from './passphrase'

/** What to say for the API's status codes. Our own errors already have a message. */
type Messages = Record<number, string>

function describe(error: unknown, messages: Messages) {
  const { status, message } = error as Error & { status?: number }
  if (error instanceof TypeError) return "Can't reach the server"
  if (status === undefined) return message || 'Something went wrong'
  if (status === 429) return 'Too many tries, try again later'
  return messages[status] ?? 'Something went wrong'
}

type Props = {
  title: string
  action: string
  submit: (data: FormData) => Promise<void>
  messages?: Messages
  back?: () => void
  children: ReactNode
  /** Beside the title. */
  tools?: ReactNode
  /** Under the main button. */
  footer?: ReactNode
}

/** A screen with one question and one main button. */
export function Form({ title, action, submit, messages = {}, back, children, tools, footer }: Props) {
  // It holds what was typed, so don't keep it around afterwards.
  const { mutate, isPending: busy, error } = useMutation({ mutationFn: submit, gcTime: 0 })

  function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!busy) mutate(new FormData(event.currentTarget))
  }

  return <main className="auth">
    <form onSubmit={run} aria-busy={busy}>
      <img src="/favicon.svg" alt="agrat" />
      <div className="title">
        {back && <button type="button" aria-label="Back" title="Back" disabled={busy} onClick={back}><ArrowLeft /></button>}
        <h1>{title}</h1>
        {tools}
      </div>
      {children}
      {error && <p role="alert">{describe(error, messages)}</p>}
      <button className="primary" disabled={busy}>{action}</button>
      {footer}
    </form>
  </main>
}

type FieldProps = ComponentProps<'input'> & { label: string, children?: ReactNode }

export function Field({ label, children, ...input }: FieldProps) {
  const id = useId()
  return <div className="field">
    <label htmlFor={id}>{label}</label>
    <div>
      <input id={id} required {...input} />
      {children}
    </div>
  </div>
}

export function Username(props: Partial<FieldProps>) {
  return <Field label="Username" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false}
    pattern="\s*[A-Za-z0-9_]{3,32}\s*" title="3 to 32 letters, digits or underscores" {...props} />
}

type SecretProps = Omit<FieldProps, 'children' | 'type'> & {
  /** Offers a passphrase. */
  suggest?: (phrase: string) => void
}

export function Secret({ suggest, ...input }: SecretProps) {
  const [shown, setShown] = useState(false)
  const show = shown ? 'Hide' : 'Show'
  return <Field {...input} type={shown ? 'text' : 'password'} autoCapitalize="none" spellCheck={false}>
    {suggest && <button type="button" aria-label="Suggest a passphrase" title="Suggest a passphrase"
      onClick={async () => {
        const phrase = await suggestPassphrase().catch(() => undefined)
        if (!phrase) return
        suggest(phrase)
        setShown(true)
      }}><Dices /></button>}
    <button type="button" aria-label={`${show} ${input.label.toLowerCase()}`} title={show}
      onClick={() => setShown(!shown)}>{shown ? <EyeOff /> : <Eye />}</button>
  </Field>
}

export function Code() {
  return <Field label="Authenticator code" name="code" inputMode="numeric" autoComplete="one-time-code"
    pattern="\s*[0-9]{3}\s*[0-9]{3}\s*" title="6 digits" />
}

export const text = (data: FormData, name: string) => String(data.get(name) ?? '')
export const code = (data: FormData) => text(data, 'code').replace(/\s/g, '')
