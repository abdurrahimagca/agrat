import { useTranslation } from 'react-i18next'
import { IconButton } from '@/components/Button'
import { Details } from '@/components/Details'
import { FormScreen } from '@/components/FormScreen'
import { SecretField } from '@/components/SecretField'
import { TextField } from '@/components/TextField'
import { checkGuessable, suggestPassphrase } from '@/features/keys/passphrase'
import { createRecoveryKit, groupKey, kitFileName, type RecoveryKit } from '@/features/keys/recovery'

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
  const { t } = useTranslation('auth')
  const { question, answer, kit, saved } = draft

  if (!kit) return <FormScreen key="answer" title={t('recovery')} action={t('continue')} back={back}
    submit={async () => {
      const kit = createRecoveryKit(username, question)
      await checkGuessable(answer, [username, ...question.split(/\s+/)])
      await prepare?.(kit, answer)
      setDraft({ question, answer, kit })
    }}>
    <TextField autoFocus name="question" label={t('secretQuestion')} maxLength={256} autoComplete="off"
      value={question} onValueChange={question => setDraft({ question, answer })} />
    <SecretField name="answer" label={t('secretAnswer')} autoComplete="off" minLength={20} value={answer}
      onValueChange={answer => setDraft({ question, answer })}
      suggest={async () => setDraft({ question, answer: await suggestPassphrase() })} />
  </FormScreen>

  return <FormScreen key="kit" title={t('recoveryKit')} action={t(saved ? 'continue' : 'saveKit')}
    back={() => setDraft({ question, answer })}
    tools={<IconButton icon="print" label={t('printKit')} onClick={() => {
      window.print()
      setDraft({ ...draft, saved: true })
    }} />}
    submit={async () => {
      if (saved) return next()
      download(kit)
      setDraft({ ...draft, saved: true })
    }}>
    <Details items={[
      [t('username'), kit.username],
      [t('recoveryKey'), groupKey(kit.key)],
      [t('secretQuestion'), kit.question],
    ]} />
  </FormScreen>
}
