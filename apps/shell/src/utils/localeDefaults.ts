/**
 * Locale Defaults Utility
 *
 * Pure functions for deriving locale-aware school configuration defaults
 * from tenant regional settings. Used by useLocaleDefaults() hook and
 * directly by components that need locale derivation without React context.
 */

export type DayOfWeek = 'sunday' | 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday'

export interface RegionalSettings {
  defaultTimezone?: string
  defaultLocale?: string
  defaultDateFormat?: string
  defaultTimeFormat?: '12h' | '24h'
  defaultWeekStartsOn?: 'sunday' | 'monday'
  defaultCurrency?: string
  defaultCalendarSystem?: 'gregorian' | 'bikram_sambat'
  enableDualDateDisplay?: boolean
  defaultNumberFormat?: string
}

/** The weekly holiday a new school starts with: Saturday and Sunday, in Nepal too. */
export const DEFAULT_WEEKEND_DAYS: DayOfWeek[] = ['saturday', 'sunday']

/**
 * Derive school days (working days) by excluding weekend days.
 */
export function deriveSchoolDays(weekendDays: DayOfWeek[]): DayOfWeek[] {
  const allDays: DayOfWeek[] = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
  return allDays.filter(d => !weekendDays.includes(d))
}

/**
 * Check if the tenant is configured for Nepal locale.
 */
export function isNepalLocale(regional: RegionalSettings | null | undefined): boolean {
  if (!regional) return false
  return (
    regional.defaultCalendarSystem === 'bikram_sambat' ||
    regional.defaultCurrency === 'NPR' ||
    regional.defaultTimezone === 'Asia/Kathmandu'
  )
}

/**
 * Get a human-readable weekend description for display hints.
 */
export function getWeekendHint(weekendDays: DayOfWeek[], schoolDays: DayOfWeek[]): string {
  const formatDays = (days: DayOfWeek[]) => {
    const labels: Record<DayOfWeek, string> = {
      sunday: 'Sun', monday: 'Mon', tuesday: 'Tue', wednesday: 'Wed',
      thursday: 'Thu', friday: 'Fri', saturday: 'Sat',
    }
    return days.map(d => labels[d]).join('–')
  }

  const schoolRange = formatDays(schoolDays)
  const weekendRange = formatDays(weekendDays)

  return `${schoolRange} instructional · ${weekendRange} non-instructional weekend`
}
