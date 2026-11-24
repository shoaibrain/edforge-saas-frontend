import { schoolDateParts } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'

/** A day in the school's calendar: Bikram Sambat first, the Gregorian date beneath it. */
export function SchoolDate({ value }: { value: string | null | undefined }) {
  const { i18n } = useTranslation()
  const parts = schoolDateParts(value, 'medium', { language: i18n?.language, secondary: true })
  if (!parts) return <span>—</span>
  return (
    <span className="inline-flex flex-col">
      <span className="whitespace-nowrap">{parts.primary}</span>
      {parts.secondary && <span className="whitespace-nowrap text-xs font-normal text-[rgb(var(--text-tertiary))]">{parts.secondary}</span>}
    </span>
  )
}
