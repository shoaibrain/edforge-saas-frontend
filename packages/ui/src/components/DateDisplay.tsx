/**
 * DateDisplay
 *
 * Presentational component that renders dates with automatic BS/AD conversion
 * based on the current locale. Drop-in replacement for raw date strings.
 */

import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { adToBS, formatBSDate, formatBSLong, formatBSShort } from '@edforge/date-utils'
import type { CalendarSystem } from '@edforge/date-utils'
import { BS_MONTH_NAMES_NE, BS_MONTH_NAMES_EN } from '@edforge/date-utils'

interface DateDisplayProps {
  /** The date to display. Accepts Date object, ISO string, or null/undefined */
  date: Date | string | null | undefined
  /** Display format */
  format?: 'short' | 'medium' | 'long' | 'numeric'
  /** Show both BS and AD dates */
  showDual?: boolean
  /** Override calendar system (default: auto, follows locale) */
  calendar?: CalendarSystem
  /** Additional CSS classes */
  className?: string
}

export function DateDisplay({
  date,
  format = 'numeric',
  showDual = false,
  calendar = 'auto',
  className,
}: DateDisplayProps) {
  const { i18n } = useTranslation()

  const display = useMemo(() => {
    if (!date) return '—'

    // A date-only string ("2026-06-11") is a calendar day, not UTC midnight:
    // `new Date()` would read it as UTC and show the day before west of UTC.
    const d =
      typeof date === 'string'
        ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T00:00:00` : date)
        : date
    if (isNaN(d.getTime())) return '—'

    const useBS = calendar === 'bs' || (calendar === 'auto' && i18n.language === 'ne')
    const monthNames = i18n.language === 'ne' ? BS_MONTH_NAMES_NE : BS_MONTH_NAMES_EN

    const bsDate = showDual || useBS ? adToBS(d) : null

    if (showDual) {
      const ad = d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
      if (!bsDate) return ad
      const bs = formatBSDate(bsDate)
      return useBS ? `${bs} (${ad})` : `${ad} (${bs})`
    }

    if (bsDate) {
      const bs = bsDate
      switch (format) {
        case 'long':
          return formatBSLong(bs, monthNames)
        case 'short':
          return formatBSShort(bs)
        case 'medium':
        case 'numeric':
        default:
          return formatBSDate(bs)
      }
    }

    const ad = formatAD(d, format)
    // A BS display of a date outside the BS range names its calendar.
    return useBS ? `${ad} AD` : ad
  }, [date, format, showDual, calendar, i18n.language])

  return <span className={className}>{display}</span>
}

function formatAD(d: Date, format: 'short' | 'medium' | 'long' | 'numeric'): string {
  switch (format) {
    case 'long':
      return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
    case 'medium':
      return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
    case 'short':
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    case 'numeric':
    default:
      return d.toLocaleDateString('en-US', { year: 'numeric', month: '2-digit', day: '2-digit' })
  }
}
