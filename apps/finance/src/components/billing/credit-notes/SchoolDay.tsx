import { schoolDateParts, type SchoolDateOptions } from '@edforge/date-utils'

/** A day in the school's calendar, with the Gregorian date beneath a Bikram Sambat one. */
export function SchoolDay({ value, options }: { value: string | null | undefined; options: SchoolDateOptions }) {
  const parts = schoolDateParts(value, 'medium', { ...options, secondary: true })
  if (!parts) return <span>—</span>
  return (
    <span className="flex flex-col">
      <span className="whitespace-nowrap">{parts.primary}</span>
      {parts.secondary && <span className="whitespace-nowrap text-xs text-[rgb(var(--text-tertiary))]">{parts.secondary}</span>}
    </span>
  )
}
