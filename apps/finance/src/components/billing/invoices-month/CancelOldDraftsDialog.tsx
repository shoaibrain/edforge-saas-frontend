/**
 * Cancel old drafts: choose how old, see what the server's dry run matches,
 * confirm, then the result. The server cancels every draft of the year that
 * is old enough and cannot be given chosen invoices, so the plan says so; a
 * plan from an earlier check that answers late is dropped.
 */
import { useRef, useState } from 'react'
import { useTranslation } from '@edforge/i18n'
import { Button, Field, InlineAlert, Input, Modal, ModalFooter, PreviewApply, RadioGroup, type PreviewLine } from '@edforge/ui'
import { readApiError } from '@edforge/api-client/errors'
import { useBulkCancelDrafts, type BulkCancelDraftsResult } from '@edforge/finance-services'
import { financeErrorMessage } from '../../../lib/finance-error-messages'
import { DRAFT_AGE_CHOICES } from './invoice-view'
import { useLocalNumbers } from '../../../hooks/useLocalNumbers'

const OTHER = 'other'
const AGE_LABEL_ID = 'cancel-drafts-age'

type Translate = (key: string, options?: Record<string, unknown>) => string

/** The server's refusal in plain words, or null when it is not one it documents. */
function cancelDraftsRefusal(err: unknown, t: Translate): string | null {
  const { status, code } = readApiError(err)
  if (code === 'FINANCE_STAFF_REQUIRED') return t('draftsTray.refused.staff')
  if (status === 403) return t('draftsTray.refused.permission')
  if (status === 400) return t('draftsTray.refused.invalid')
  return financeErrorMessage(err, t)
}

function wholeDays(text: string): number | null {
  const n = Number(text.trim())
  return text.trim() !== '' && Number.isInteger(n) && n >= 1 ? n : null
}

export interface CancelOldDraftsDialogProps {
  schoolId: string
  /** The year's name: the server matches it exactly against each invoice's year. */
  yearName: string
  /** The year as captions show it. */
  yearLabel: string
  onClose: () => void
}

export function CancelOldDraftsDialog({ schoolId, yearName, yearLabel, onClose }: CancelOldDraftsDialogProps) {
  const { t } = useTranslation('payments')
  const { vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`draftsTray.${key}`, vals(o))
  const preview = useBulkCancelDrafts(schoolId)
  const cancel = useBulkCancelDrafts(schoolId)

  const [step, setStep] = useState<'choose' | 'preview' | 'done'>('choose')
  const [choice, setChoice] = useState('30')
  const [otherText, setOtherText] = useState('')
  const [age, setAge] = useState(30)
  const [plan, setPlan] = useState<BulkCancelDraftsResult | null>(null)
  const [planError, setPlanError] = useState<unknown>(null)
  const [refusal, setRefusal] = useState<string | null>(null)
  const [done, setDone] = useState<BulkCancelDraftsResult | null>(null)
  const asked = useRef(0)

  const days = choice === OTHER ? wholeDays(otherText) : Number(choice)
  const busy = cancel.isPending

  const check = async (olderThanDays: number) => {
    const id = ++asked.current
    setAge(olderThanDays)
    setPlan(null)
    setPlanError(null)
    setRefusal(null)
    setStep('preview')
    try {
      const result = await preview.mutateAsync({ olderThanDays, academicYear: yearName, dryRun: true })
      if (id === asked.current) setPlan(result)
    } catch (err) {
      if (id === asked.current) setPlanError(err)
    }
  }

  const run = async () => {
    if (!plan) return
    setRefusal(null)
    try {
      setDone(await cancel.mutateAsync({ olderThanDays: age, academicYear: yearName, dryRun: false }))
      setStep('done')
    } catch (err) {
      setRefusal(cancelDraftsRefusal(err, t) ?? k('refused.failed'))
    }
  }

  const close = () => {
    if (!busy) onClose()
  }

  const ageOptions = [
    ...DRAFT_AGE_CHOICES.map((n) => ({ value: String(n), label: k('dialog.days', { count: n }) })),
    { value: OTHER, label: k('dialog.other') },
  ]
  const otherInvalid = choice === OTHER && otherText.trim() !== '' && days === null
  const planRefusal = planError ? cancelDraftsRefusal(planError, t) : null
  const matched = plan?.matched ?? 0

  const lines: PreviewLine[] =
    plan && matched > 0
      ? [
          {
            id: 'cancelled',
            tone: 'red',
            label: k('plan.match', { count: matched }),
            detail:
              matched > plan.sample.length
                ? k('plan.sampleMore', { numbers: plan.sample.join(', '), count: matched - plan.sample.length })
                : plan.sample.join(', '),
          },
          { id: 'stays', tone: 'teal', label: k('plan.stays', { count: age }) },
        ]
      : []

  return (
    <Modal presentation="auto" open onClose={close} title={k('dialog.title')} description={k('dialog.description', { year: yearLabel })} size="lg">
      {step === 'choose' && (
        <>
          <div className="flex flex-col gap-4">
            <Field label={k('dialog.age')} required controlId={AGE_LABEL_ID} helperText={k('dialog.helper')}>
              <RadioGroup aria-labelledby={`${AGE_LABEL_ID}-label`} direction="horizontal" options={ageOptions} value={choice} onChange={setChoice} />
            </Field>
            {choice === OTHER && (
              <Field label={k('dialog.otherDays')} required error={otherInvalid ? k('dialog.otherInvalid') : undefined}>
                <Input type="number" inputMode="numeric" min={1} step={1} className="w-32" value={otherText} onChange={(e) => setOtherText(e.target.value)} />
              </Field>
            )}
          </div>
          <ModalFooter>
            <Button variant="outline" onClick={onClose}>{k('dialog.keep')}</Button>
            <Button onClick={() => days !== null && void check(days)} disabled={days === null}>{k('dialog.check')}</Button>
          </ModalFooter>
        </>
      )}

      {step === 'preview' && (
        <PreviewApply
          title={k('plan.title')}
          summary={k('plan.summary', { year: yearLabel, count: age })}
          state={plan ? 'ready' : planError ? 'failed' : 'loading'}
          loadingLabel={k('plan.loading')}
          failed={planRefusal ? { message: planRefusal } : { message: k('plan.failed'), retryLabel: k('plan.retry'), onRetry: () => void check(age) }}
          lines={lines}
          empty={k('plan.empty', { year: yearLabel, count: age })}
          warnings={matched > 0 ? [k('plan.warning')] : []}
          refusal={refusal && <InlineAlert variant="danger">{refusal}</InlineAlert>}
          confirm={matched > 0 ? { label: k('plan.confirm', { count: matched }) } : undefined}
          back={{ label: k('plan.back'), onClick: () => setStep('choose') }}
          primary={
            plan && matched === 0
              ? { label: k('plan.close'), onClick: onClose }
              : { label: plan ? k('plan.apply', { count: matched }) : k('plan.applyAny'), onClick: () => void run(), danger: true, busy }
          }
        />
      )}

      {step === 'done' && done && (
        <>
          <InlineAlert variant={done.cancelled === done.matched ? 'success' : 'warning'} title={k('done.title', { count: done.cancelled })}>
            {done.matched > done.cancelled && <span className="block">{k('done.skipped', { count: done.matched - done.cancelled })}</span>}
            <span className="block">{k('done.catchUp')}</span>
          </InlineAlert>
          <ModalFooter>
            <Button onClick={onClose}>{k('done.close')}</Button>
          </ModalFooter>
        </>
      )}
    </Modal>
  )
}
