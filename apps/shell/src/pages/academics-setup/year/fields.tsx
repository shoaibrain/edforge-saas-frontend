/** Form pieces the planner's panels share: a school-calendar date with its AD day as a hint, and a write's error. */
import { useId } from 'react'
import { useTranslation } from '@edforge/i18n'
import { formatSchoolDate, weekdayName } from '@edforge/date-utils'
import { DateInput, InlineAlert } from '@edforge/ui'
import type { PlanCalendar } from './plan'
import { writeErrorKey } from './terms'

/** The AD day a BS date falls on, as a hint: "Sat Jul 17". */
export function adHint(iso: string, language: string): string {
  const weekday = new Date(`${iso.slice(0, 10)}T00:00:00Z`).getUTCDay()
  return `${weekdayName(weekday, language, 'short')} ${formatSchoolDate(iso, 'monthDay', { calendar: 'gregorian', language })}`
}

/** A BS date field shows the AD day under it; a Gregorian one needs no hint. */
export function DateField({
  label,
  value,
  onChange,
  calendar,
  language,
  today,
  invalid,
}: {
  label: string
  value: string
  onChange: (iso: string) => void
  calendar: PlanCalendar
  language: string
  today: string
  invalid?: boolean
}) {
  const id = useId()
  const hint = calendar === 'bikram_sambat' && value ? adHint(value, language) : ''
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-[rgb(var(--text-secondary))]">
        {label}
      </label>
      <DateInput
        id={id}
        value={value}
        onChange={onChange}
        calendarSystem={calendar}
        today={today}
        className={invalid ? '[&>button]:min-h-11 [&>input]:min-h-11 [&>button]:border-[rgb(var(--state-danger-fg))]' : '[&>button]:min-h-11 [&>input]:min-h-11'}
      />
      {hint && <span className="text-sm tabular-nums text-[rgb(var(--text-tertiary))]">{hint}</span>}
    </div>
  )
}

export function WriteError({ error }: { error: unknown }) {
  const { t } = useTranslation('calendar')
  if (!error) return null
  const { key, message } = writeErrorKey(error)
  return (
    <InlineAlert variant="danger" title={t(`year.write.${key}`)}>
      {message}
    </InlineAlert>
  )
}
