import { DateInput, Field } from '@edforge/ui'
import { useSchoolDate } from '@edforge/date-utils'

interface SchoolDateFieldProps {
  label: string
  id: string
  value: string
  onChange: (isoDate: string) => void
  required?: boolean
  error?: string
  helpText?: string
}

/** A date in the school's calendar (Bikram Sambat first where the school uses it). */
export function SchoolDateField({ label, id, value, onChange, required, error, helpText }: SchoolDateFieldProps) {
  const { today, calendar } = useSchoolDate()
  return (
    <Field label={label} required={required} error={error} helperText={helpText} controlId={id}>
      <DateInput id={id} value={value} onChange={onChange} calendarSystem={calendar} today={today} />
    </Field>
  )
}
