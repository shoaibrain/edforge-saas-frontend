import { DateInput, Field, bsYearsBefore } from '@edforge/ui'
import { useSchoolDate } from '@edforge/date-utils'

interface SchoolDateFieldProps {
  label: string
  id: string
  value: string
  onChange: (isoDate: string) => void
  required?: boolean
  error?: string
  helpText?: string
  /** CAL-10: an empty BS calendar opens this many years back (a date of birth), not on this month. */
  defaultYearsBack?: number
  /** No day after the school's today can be picked (a date of birth). */
  pastOnly?: boolean
}

/** A date in the school's calendar (Bikram Sambat first where the school uses it). */
export function SchoolDateField({ label, id, value, onChange, required, error, helpText, defaultYearsBack, pastOnly }: SchoolDateFieldProps) {
  const { today, calendar } = useSchoolDate()
  return (
    <Field label={label} required={required} error={error} helperText={helpText} controlId={id}>
      <DateInput
        id={id}
        value={value}
        onChange={onChange}
        calendarSystem={calendar}
        today={today}
        max={pastOnly ? today : undefined}
        defaultYear={defaultYearsBack ? bsYearsBefore(today, defaultYearsBack) : undefined}
      />
    </Field>
  )
}
