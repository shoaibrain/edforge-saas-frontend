import { getBsMonthName } from '@aibrains/shared-types'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { formatDate } from '../../../utils/format-date'
import type { StatementPeriod } from './statement-periods'

/** "Kartik 2083", "November 2026" or the academic year's name. */
export function periodName(period: StatementPeriod, language: string): string | null {
  const name = period.name
  if (!name) return null
  if (name.kind === 'year') return name.name
  if (name.kind === 'bsMonth') {
    return `${getBsMonthName(name.month, language === 'ne' ? 'ne' : 'en')} ${name.year}`
  }
  const month = new Intl.DateTimeFormat(language === 'ne' ? 'ne-NP' : 'en-US', { month: 'long' }).format(
    new Date(name.year, name.month - 1, 1),
  )
  return `${month} ${name.year}`
}

/** "10/17/2026 – 11/12/2026 · Kartik 2083": the dates as the rest of finance shows them, then the month. */
export function periodRange(period: StatementPeriod, settings: ResolvedSettings, language: string): string {
  const range = `${formatDate(period.from, settings)} – ${formatDate(period.to, settings)}`
  const name = periodName(period, language)
  return name ? `${range} · ${name}` : range
}
