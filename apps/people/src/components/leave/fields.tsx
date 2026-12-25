/** The fields Ask for leave and Record leave share, as the kit draws them. */
import { useId, type ReactNode } from 'react'
import { TriangleAlert } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { useSchoolDate } from '@edforge/date-utils'
import { DateInput, Segmented, cn } from '@edforge/ui'
import { Field, Input, PlainTextarea } from '@edforge/ui/forms'
import type { LeaveLength } from '../../lib/people'

const LENGTHS = [['full_day', 'full'], ['half_day_am', 'morning'], ['half_day_pm', 'afternoon']] as const
export const FIELD = 'mb-4 flex flex-col gap-1.5'

export function Problem({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className="ef-ferr m-0">
      <TriangleAlert aria-hidden="true" />
      <span>{children}</span>
    </p>
  )
}

/** One day, in the school's calendar: the device's own date field, or the Bikram Sambat picker. */
export function DayField({ label, value, min, invalid, onChange }: { label: string; value: string; min?: string; invalid: boolean; onChange: (day: string) => void }) {
  const { calendar, today } = useSchoolDate()
  const id = useId()
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{label}</label>
      {calendar === 'bikram_sambat' ? (
        <DateInput id={id} value={value} onChange={onChange} calendarSystem={calendar} today={today} />
      ) : (
        <Input id={id} type="date" value={value} min={min} invalid={invalid} onChange={(e) => onChange(e.target.value)} />
      )}
    </div>
  )
}

export function HowMuch({ value, onChange, problem }: { value: LeaveLength; onChange: (length: LeaveLength) => void; problem: boolean }) {
  const { t } = useTranslation('people')
  return (
    <div className={FIELD}>
      <span className="ef-fld-label" aria-hidden="true">{t('leaveBoard.ask.how')}</span>
      <Segmented aria-label={t('leaveBoard.ask.how')} className="flex w-full [&>button]:flex-1" value={value} onChange={onChange} options={LENGTHS.map(([length, word]) => ({ value: length, label: t(`leaveBoard.ask.${word}`) }))} />
      {problem && <Problem>{t('leaveBoard.ask.error.half')}</Problem>}
    </div>
  )
}

export function Why({ value, onChange, seenBy, placeholder, tall = false, flush = false, autoFocus }: { value: string; onChange: (reason: string) => void; seenBy: string; placeholder?: string; tall?: boolean; /** No space under it: it ends a panel's foot. */ flush?: boolean; autoFocus?: boolean }) {
  const { t } = useTranslation('people')
  return (
    <div className={flush ? undefined : 'mb-4'}>
      <Field label={t('leaveBoard.ask.why')} optionalText={seenBy}>
        <PlainTextarea
          rows={1}
          maxLength={500}
          autoFocus={autoFocus}
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          data-clarity-mask="true"
          className={cn('block field-sizing-content w-full rounded-[var(--radius-sm)] border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-3 py-2 text-sm leading-5.5 text-[rgb(var(--text-primary))] placeholder:text-[rgb(var(--text-tertiary))] focus:border-transparent focus:outline-2 focus:outline-solid focus:outline-[rgb(var(--tint))] touch:py-2.5 touch:text-base touch:leading-5.5', tall ? 'min-h-18' : 'min-h-10 touch:min-h-11 phone:min-h-16.5')}
        />
      </Field>
    </div>
  )
}
