/**
 * Date formatting utilities for the Finance module.
 *
 * All functions accept an optional `settings` parameter (ResolvedSettings).
 * When provided, formatting uses the tenant's configured locale, dateFormat,
 * timezone, and calendarSystem. When absent, falls back to the original
 * en-GB / DD/MM/YYYY behavior for backward compatibility.
 */

import { isoDateInTimeZone, schoolDateParts, toBSString, type SchoolDateOptions, type SchoolDateParts } from '@edforge/date-utils'
import { i18n } from '@edforge/i18n'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'

// ============================================================================
// INTERNAL HELPERS
// ============================================================================

/** The tenant's zone if the runtime knows it, else UTC: a bad setting must not crash a finance screen. */
function usableTimeZone(timeZone: string | undefined): string | undefined {
  if (!timeZone) return undefined
  try {
    new Intl.DateTimeFormat('en-US', { timeZone })
    return timeZone
  } catch {
    return 'UTC'
  }
}

/**
 * A date in the tenant's dateFormat. The locale supplies the digits; the
 * ORDER and separators come from the setting, so an en-US locale with a
 * DD/MM/YYYY tenant still shows 13/11/2026 (Intl alone would reorder it).
 */
function formatInTenantPattern(date: Date, settings: ResolvedSettings, timeZone: string | undefined): string {
  const zone = usableTimeZone(timeZone)
  const parts = new Intl.DateTimeFormat(settings.locale, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    ...(zone ? { timeZone: zone } : {}),
  }).formatToParts(date)
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? ''
  switch (settings.dateFormat) {
    case 'YYYY-MM-DD':
      return `${part('year')}-${part('month')}-${part('day')}`
    case 'YYYY/MM/DD':
      return `${part('year')}/${part('month')}/${part('day')}`
    case 'DD/MM/YYYY':
      return `${part('day')}/${part('month')}/${part('year')}`
    case 'MM/DD/YYYY':
      return `${part('month')}/${part('day')}/${part('year')}`
    default:
      // An unrecognised format must not silently reorder day and month.
      return `${part('year')}-${part('month')}-${part('day')}`
  }
}

/** Parse a date string, treating date-only strings as local (not UTC) */
function parseDate(dateStr: string): Date {
  // Date-only string (YYYY-MM-DD) — append T00:00:00 to parse as local
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return new Date(dateStr + 'T00:00:00')
  }
  return new Date(dateStr)
}

/** Check if a date string is date-only (no time component) */
function isDateOnly(dateStr: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(dateStr)
}

// ============================================================================
// PUBLIC API
// ============================================================================

/**
 * The tenant's calendar day for a value. A date-only string already is one; a
 * timestamp becomes the day it falls on in the tenant's time zone, so its
 * Bikram Sambat date names the same day as the Gregorian date shown beside it.
 */
export function tenantIsoDay(dateStr: string, settings: ResolvedSettings): string {
  return isDateOnly(dateStr) ? dateStr : isoDateInTimeZone(settings.timezone, parseDate(dateStr))
}

/** The tenant's calendar, zone and date format for the shared school-date formatter. */
export function schoolDateOptions(settings: ResolvedSettings, language?: string): SchoolDateOptions {
  return { calendar: settings.calendarSystem, timeZone: settings.timezone, dateFormat: settings.dateFormat, language }
}

/**
 * A date as people read it, never numeric: "9 Jan 2027" on a Gregorian school,
 * the school's own calendar first on Bikram Sambat with the Gregorian day as
 * `secondary` when dual display is on. Empty parts for a missing or bad value.
 */
export function formatDateMedium(dateStr: string | null | undefined, settings: ResolvedSettings): SchoolDateParts {
  const parts = dateStr ? schoolDateParts(dateStr, 'medium', { ...schoolDateOptions(settings), secondary: settings.enableDualDateDisplay }) : null
  return parts ?? { primary: '\u2014', secondary: null }
}

/**
 * A date on the Gregorian calendar in the tenant's dateFormat, whatever the
 * school's calendar. Only for text that names the Gregorian date as such;
 * everything else uses `formatDate`.
 */
export function formatDateAd(
  dateStr: string | null | undefined,
  settings: ResolvedSettings,
): string {
  if (!dateStr) return '\u2014'
  const date = parseDate(dateStr)
  if (isNaN(date.getTime())) return '\u2014'

  // A date-only string is a calendar day: read it at UTC midnight in UTC so
  // it never shifts. A timestamp is shown as the school's day.
  return isDateOnly(dateStr)
    ? formatInTenantPattern(new Date(dateStr + 'T00:00:00Z'), settings, 'UTC')
    : formatInTenantPattern(date, settings, settings.timezone)
}

/**
 * A date as the school reads it: "1 Baishakh 2083" on a Bikram Sambat school,
 * the tenant's numeric dateFormat otherwise. For display only; send and export
 * the ISO value.
 */
export function formatDate(
  dateStr: string | null | undefined,
  settings: ResolvedSettings,
): string {
  if (settings.calendarSystem !== 'bikram_sambat') return formatDateAd(dateStr, settings)
  if (!dateStr || isNaN(parseDate(dateStr).getTime())) return '\u2014'
  return schoolDateParts(tenantIsoDay(dateStr, settings), 'medium', schoolDateOptions(settings, i18n.language))?.primary ?? '\u2014'
}

/**
 * Format an ISO datetime string with date + time.
 *
 * With settings: uses locale, dateFormat, and timezone.
 * Without settings: DD/MM/YYYY HH:mm via en-GB (backward compat).
 */
export function formatDateTime(
  dateStr: string | null | undefined,
  settings: ResolvedSettings,
): string {
  if (!dateStr) return '\u2014'
  const date = parseDate(dateStr)
  if (isNaN(date.getTime())) return '\u2014'

  return `${formatDate(dateStr, settings)}, ${formatTime(dateStr, settings)}`
}

/** The time of an ISO datetime, in the tenant's time zone and 12h/24h format. */
export function formatTime(
  dateStr: string | null | undefined,
  settings: ResolvedSettings,
): string {
  if (!dateStr) return '\u2014'
  const date = parseDate(dateStr)
  if (isNaN(date.getTime())) return '\u2014'
  const twelveHour = settings.timeFormat === '12h'
  return new Intl.DateTimeFormat(settings.locale, {
    hour: twelveHour ? 'numeric' : '2-digit',
    minute: '2-digit',
    hour12: twelveHour,
    timeZone: usableTimeZone(settings.timezone),
  }).format(date)
}

/**
 * Shown in place of a BS date when the AD date is outside the BS calendar's
 * range, so an implausible date reads as one instead of as a real BS day.
 */
function bsOutOfRangeMarker(): string {
  return i18n.t('dates.outsideBsRange', { ns: 'payments' })
}

/**
 * Format an AD date string with optional dual AD + BS display.
 *
 * With settings: only appends BS when calendarSystem === 'bikram_sambat'
 * AND enableDualDateDisplay === true.
 * Without settings: always appends BS (backward compat).
 */
export function formatDateDual(
  dateStr: string | null | undefined,
  settings: ResolvedSettings,
): string {
  if (!dateStr) return '\u2014'
  const date = parseDate(dateStr)
  if (isNaN(date.getTime())) return '\u2014'

  const adStr = formatDateAd(dateStr, settings)

  // Only show dual format when BS calendar with dual display enabled
  const showDual = settings.calendarSystem === 'bikram_sambat' && settings.enableDualDateDisplay
  if (!showDual) return adStr

  const bsStr = toBSString(tenantIsoDay(dateStr, settings))
  return bsStr ? `${adStr} (BS: ${bsStr})` : `${adStr} (${bsOutOfRangeMarker()})`
}

/** AD and BS together whatever the tenant's dual-display setting, for agreement terms. */
export function formatDateAdBs(
  dateStr: string | null | undefined,
  settings: ResolvedSettings,
): string {
  if (!dateStr) return '—'
  const adStr = formatDateAd(dateStr, settings)
  if (adStr === '—') return adStr
  const bsStr = toBSString(tenantIsoDay(dateStr, settings))
  return bsStr ? `${adStr} (BS: ${bsStr})` : `${adStr} (${bsOutOfRangeMarker()})`
}
