import { Printer } from 'lucide-react'
import { Field, Form, Secret } from './form'
import { checkGuessable } from './passphrase'
import { createRecoveryKit, groupKey, kitFileName, type RecoveryKit } from './recovery'

function download(kit: RecoveryKit) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([JSON.stringify(kit, null, 2)], { type: 'application/json' }))
  link.download = kitFileName(kit)
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
}

export type Draft = { question: string, answer: string, kit?: RecoveryKit, saved?: boolean }
export const emptyDraft: Draft = { question: '', answer: '' }

type Props = {
  username: string
  /** Kept by the parent, so going back to these steps finds them as they were. */
  draft: Draft
  setDraft: (draft: Draft) => void
  back: () => void
  /** Runs before the kit is shown. */
  prepare?: (kit: RecoveryKit, answer: string) => Promise<void>
  next: () => void
}

/** Choose a question and answer, then save the new kit. */
export function RecoverySteps({ username, draft, setDraft, back, prepare, next }: Props) {
  const { question, answer, kit, saved } = draft

  if (!kit) return <Form key="answer" title="Recovery" action="Continue" back={back}
    submit={async () => {
      const kit = createRecoveryKit(username, question)
      await checkGuessable(answer, [username, 'agrat', ...question.split(/\s+/)])
      await prepare?.(kit, answer)
      setDraft({ question, answer, kit })
    }}>
    <Field autoFocus label="Secret question" maxLength={256} autoComplete="off" value={question}
      onChange={e => setDraft({ question: e.target.value, answer })} />
    <Secret label="Secret answer" autoComplete="off" minLength={20} value={answer}
      onChange={e => setDraft({ question, answer: e.target.value })}
      suggest={answer => setDraft({ question, answer })} />
  </Form>

  return <Form key="kit" title="Recovery kit" action={saved ? 'Continue' : 'Save kit'}
    back={() => setDraft({ question, answer })}
    tools={<button type="button" aria-label="Print kit" title="Print kit" onClick={() => {
      window.print()
      setDraft({ ...draft, saved: true })
    }}><Printer /></button>}
    submit={async () => {
      if (saved) return next()
      download(kit)
      setDraft({ ...draft, saved: true })
    }}>
    <dl>
      <dt>Username</dt><dd>{kit.username}</dd>
      <dt>Recovery key</dt><dd className="key">{groupKey(kit.key)}</dd>
      <dt>Secret question</dt><dd>{kit.question}</dd>
    </dl>
  </Form>
}
