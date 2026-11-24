import { getBsMonthName } from '@aibrains/shared-types'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { formatSchoolDateRange, localDigits } from '@edforge/date-utils'
import { schoolDateOptions } from '../../../utils/format-date'
import type { StatementPeriod } from './statement-periods'

/** "Kartik 2083", "November 2026" or the academic year's name. */
export function periodName(period: StatementPeriod, language: string): string | null {
  const name = period.name
  if (!name) return null
  if (name.kind === 'year') return localDigits(name.name, language)
  if (name.kind === 'bsMonth') {
    return `${getBsMonthName(name.month, language === 'ne' ? 'ne' : 'en')} ${localDigits(name.year, language)}`
  }
  const month = new Intl.DateTimeFormat(language === 'ne' ? 'ne-NP' : 'en-US', { month: 'long' }).format(
    new Date(name.year, name.month - 1, 1),
  )
  return `${month} ${localDigits(name.year, language)}`
}

/** "1 Kartik 2083 – 26 Kartik 2083 · Kartik 2083": the dates in the school's calendar, then the month. */
export function periodRange(period: StatementPeriod, settings: ResolvedSettings, language: string): string {
  const range = formatSchoolDateRange(period.from, period.to, 'medium', schoolDateOptions(settings, language))
  const name = periodName(period, language)
  return name ? `${range} · ${name}` : range
}
