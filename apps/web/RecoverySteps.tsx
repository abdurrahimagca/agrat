import { IconButton } from './components/Button'
import { SecretField, TextField } from './components/Field'
import { Details, FormScreen } from './components/FormScreen'
import { checkGuessable, suggestPassphrase } from './passphrase'
import { createRecoveryKit, groupKey, kitFileName, type RecoveryKit } from './recovery'
import { strings } from './strings'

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

  if (!kit) return <FormScreen key="answer" title={strings.recovery} action={strings.continue} back={back}
    submit={async () => {
      const kit = createRecoveryKit(username, question)
      await checkGuessable(answer, [username, strings.name, ...question.split(/\s+/)])
      await prepare?.(kit, answer)
      setDraft({ question, answer, kit })
    }}>
    <TextField autoFocus name="question" label={strings.secretQuestion} maxLength={256} autoComplete="off"
      value={question} onValueChange={question => setDraft({ question, answer })} />
    <SecretField name="answer" label={strings.secretAnswer} autoComplete="off" minLength={20} value={answer}
      onValueChange={answer => setDraft({ question, answer })}
      suggest={async () => setDraft({ question, answer: await suggestPassphrase() })} />
  </FormScreen>

  return <FormScreen key="kit" title={strings.recoveryKit} action={saved ? strings.continue : strings.saveKit}
    back={() => setDraft({ question, answer })}
    tools={<IconButton icon="print" label={strings.printKit} onClick={() => {
      window.print()
      setDraft({ ...draft, saved: true })
    }} />}
    submit={async () => {
      if (saved) return next()
      download(kit)
      setDraft({ ...draft, saved: true })
    }}>
    <Details items={[
      [strings.username, kit.username],
      [strings.recoveryKey, groupKey(kit.key)],
      [strings.secretQuestion, kit.question],
    ]} />
  </FormScreen>
}
