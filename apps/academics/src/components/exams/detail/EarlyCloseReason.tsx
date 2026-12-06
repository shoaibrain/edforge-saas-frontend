/**
 * EXM-1: closing an exam before its last day needs a reason (10–500
 * characters, audited). Shown inside the close confirmation when the
 * school's today is before the end date, or when the server answered 409
 * EXAM_CLOSE_BEFORE_END_DATE.
 */
import { Field, Textarea } from '@edforge/ui'
import { OVERRIDE_REASON_MAX, OVERRIDE_REASON_MIN, overrideReasonProblem } from '../../../lib/exams/transition-guards'
import { useAcademicsI18n } from '../../../lib/i18n'

export interface EarlyCloseReasonProps {
  /** The last exam day, already formatted in the school's calendar. */
  endLabel: string
  value: string
  onChange: (value: string) => void
  /** Show the length problem (after a confirm attempt or once typing stops short). */
  showError: boolean
  /** The server refused the close as early: say so. */
  refused?: boolean
  disabled?: boolean
}

export function EarlyCloseReason({ endLabel, value, onChange, showError, refused, disabled }: EarlyCloseReasonProps) {
  const { t, formatNumber } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.confirm.earlyClose.${key}`, o)
  const problem = overrideReasonProblem(value)
  return (
    <div className="mt-3 flex flex-col gap-2 text-left">
      <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{refused ? k('refused', { date: endLabel }) : k('body', { date: endLabel })}</p>
      <Field
        label={k('label')}
        required
        helperText={k('help', { min: formatNumber(OVERRIDE_REASON_MIN), max: formatNumber(OVERRIDE_REASON_MAX) })}
        error={showError && problem ? k(problem, { min: formatNumber(OVERRIDE_REASON_MIN), max: formatNumber(OVERRIDE_REASON_MAX) }) : undefined}
      >
        <Textarea value={value} maxLength={OVERRIDE_REASON_MAX} showCharacterCount rows={3} disabled={disabled} onChange={(e) => onChange(e.target.value)} />
      </Field>
    </div>
  )
}
