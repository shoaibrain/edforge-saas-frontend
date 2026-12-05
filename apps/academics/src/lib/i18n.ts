import { useCallback, useMemo } from 'react'
import {
  normalizeLocaleCode,
  useTranslation,
  type LocaleCode,
} from '@edforge/i18n'
import enAcademics from '@edforge/i18n/locales/en/academics.json'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { isIsoDay, localDigits } from '@edforge/date-utils'
import { useIsPhonePortrait, type DataTableExportFormat, type DataTableLabels } from '@edforge/ui'
import type { AttendanceStatus } from '../services/academics.service'

const DATE_FALLBACK = '—'
type TranslateOptions = Record<string, unknown> & { defaultValue?: string; count?: number | string }

const ATTENDANCE_STATUS_LABEL_FALLBACKS: Record<AttendanceStatus, string> = {
  present: 'Present',
  absent: 'Absent',
  late: 'Tardy',
  excused: 'Excused',
  remote: 'Remote',
  half_day: 'Half Day',
  early_departure: 'Early Dep.',
}

/**
 * The workspace time zone the shell broadcasts, read when a date is formatted. Undefined when it is
 * not known yet or the runtime does not know the zone: the viewer's zone stands in rather than throwing.
 */
function workspaceZone(): string | undefined {
  try {
    const timeZone = getSchoolContext().resolvedSettings?.timezone
    if (!timeZone) return undefined
    new Intl.DateTimeFormat('en-US', { timeZone })
    return timeZone
  } catch {
    return undefined
  }
}

function humanizeEnum(value: string): string {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase())
}

function lookupFallback(key: string, options?: TranslateOptions): string | undefined {
  if (typeof options?.count === 'number') {
    const suffix = options.count === 1 ? '_one' : '_other'
    const plural = getStringByPath(enAcademics, `${key}${suffix}`)
    if (plural) return plural
    if (options.count === 1) return getStringByPath(enAcademics, key) ?? getStringByPath(enAcademics, `${key}_other`)
  }
  return getStringByPath(enAcademics, key)
}

function getStringByPath(source: unknown, key: string): string | undefined {
  let cursor: unknown = source
  for (const segment of key.split('.')) {
    if (cursor == null || typeof cursor !== 'object') return undefined
    cursor = (cursor as Record<string, unknown>)[segment]
  }
  return typeof cursor === 'string' ? cursor : undefined
}

function interpolate(template: string, options?: TranslateOptions): string {
  if (!options) return template
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, token) => {
    const value = options[token]
    return value == null ? match : String(value)
  })
}

/** A key's English text whatever the active language: the bundled English strings. */
export function englishText(key: string, options?: TranslateOptions): string {
  return interpolate(lookupFallback(key, options) ?? key, options)
}

export function useAcademicsI18n() {
  const { t: rawT, i18n } = useTranslation('academics')
  const locale = normalizeLocaleCode(i18n.language) as LocaleCode

  const t = useCallback(
    (key: string, options?: TranslateOptions): string => {
      const translated = rawT(key, options as never) as unknown
      if (typeof translated === 'string' && translated !== key) return translated
      const fallback = options?.defaultValue ?? lookupFallback(key, options) ?? key
      return interpolate(fallback, options)
    },
    [rawT],
  )

  const formatNumber = useCallback(
    (value: number) => new Intl.NumberFormat(locale).format(value),
    [locale],
  )

  const formatCount = useCallback(
    (key: string, count: number, options?: TranslateOptions) =>
      t(key, {
        ...options,
        count,
        value: formatNumber(count),
      }),
    [formatNumber, t],
  )

  const formatDate = useCallback(
    (
      value: string | Date | null | undefined,
      options: Intl.DateTimeFormatOptions = {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      },
    ) => {
      if (!value) return DATE_FALLBACK
      // A date-only value is a calendar day: read in UTC it never shows the day before west of UTC.
      if (isIsoDay(value)) return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`))
      const date = value instanceof Date ? value : new Date(value)
      if (Number.isNaN(date.getTime())) return DATE_FALLBACK
      // A timestamp is an instant: name its day (and time) in the school's zone, the
      // zone the header's "today" uses, not the viewer's (#752 CAL-6).
      const timeZone = workspaceZone()
      return new Intl.DateTimeFormat(locale, { ...(timeZone ? { timeZone } : {}), ...options }).format(date)
    },
    [locale],
  )

  const formatDateTime = useCallback(
    (value: string | Date | null | undefined) =>
      formatDate(value, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
    [formatDate],
  )

  const enumLabel = useCallback(
    (keyPrefix: string, value: string | null | undefined) => {
      if (!value) return DATE_FALLBACK
      return t(`${keyPrefix}.${value}`, { defaultValue: humanizeEnum(value) })
    },
    [t],
  )

  const attendanceStatusLabel = useCallback(
    (value: AttendanceStatus | null | undefined) => {
      if (!value) return DATE_FALLBACK
      return t(`attendance.status.${value}.label`, {
        defaultValue: ATTENDANCE_STATUS_LABEL_FALLBACKS[value] ?? humanizeEnum(value),
      })
    },
    [t],
  )

  const attendanceStatusShortLabel = useCallback(
    (value: AttendanceStatus | null | undefined, fallback = '') => {
      if (!value) return fallback
      return t(`attendance.status.${value}.short`, { defaultValue: fallback || humanizeEnum(value) })
    },
    [t],
  )

  const dataTableLabels = useMemo<DataTableLabels>(
    () => ({
      errorTitle: t('dataTable.errorTitle'),
      errorDescription: t('dataTable.errorDescription'),
      retry: t('dataTable.retry'),
      clearSearch: t('dataTable.clearSearch'),
      clearFilters: t('dataTable.clearFilters'),
      clearActiveFilters: (count) => t('dataTable.clearActiveFilters', { count }),
      clearSelection: t('dataTable.clearSelection'),
      selectedRows: (count) => t('dataTable.selectedRows', { count }),
      paginationShowing: (start, end, total) =>
        t('dataTable.paginationShowing', { start, end, total }),
      rowsPerPage: (size) => t('dataTable.rowsPerPage', { size }),
      previousPage: t('dataTable.previousPage'),
      nextPage: t('dataTable.nextPage'),
      loadingPage: t('dataTable.loadingPage'),
      rowDensity: t('dataTable.rowDensity'),
      comfortableDensity: t('dataTable.comfortableDensity'),
      comfortableDensityTitle: t('dataTable.comfortableDensityTitle'),
      compactDensity: t('dataTable.compactDensity'),
      compactDensityTitle: t('dataTable.compactDensityTitle'),
      viewOptions: t('dataTable.viewOptions'),
      toggleColumns: t('dataTable.toggleColumns'),
      moreFilters: t('dataTable.moreFilters'),
      export: t('dataTable.export'),
      exportFormat: (format: DataTableExportFormat) =>
        t(`dataTable.exportFormats.${format}`),
      xlsxUnavailable: t('dataTable.xlsxUnavailable'),
      filterAriaLabel: (title) => t('dataTable.filterAriaLabel', { title }),
      clearFilter: t('dataTable.clearFilter'),
      partialSearch: t('dataTable.partialSearch'),
      continueSearching: t('dataTable.continueSearching'),
    }),
    [t],
  )

  return {
    t,
    i18n,
    locale,
    dataTableLabels,
    formatNumber,
    formatCount,
    formatDate,
    formatDateTime,
    enumLabel,
    attendanceStatusLabel,
    attendanceStatusShortLabel,
  }
}

/**
 * Text as an upright phone writes it: any digits in the UI language's, so
 * Devanagari in Nepali (#756 §2, P9), whatever digits the browser's number
 * data gives for the locale ("कक्षा 6" → "कक्षा ६"). Elsewhere unchanged.
 */
export function usePhoneDigits(): (text: string) => string {
  const { i18n } = useAcademicsI18n()
  const portrait = useIsPhonePortrait()
  const language = i18n.language
  return useCallback((text: string) => (portrait ? localDigits(text, language) : text), [portrait, language])
}

/** A count as an upright phone writes it (`usePhoneDigits`); elsewhere `formatNumber`, unchanged. */
export function usePhoneNumber(): (value: number) => string {
  const { formatNumber } = useAcademicsI18n()
  const digits = usePhoneDigits()
  return useCallback((value: number) => digits(formatNumber(value)), [digits, formatNumber])
}
