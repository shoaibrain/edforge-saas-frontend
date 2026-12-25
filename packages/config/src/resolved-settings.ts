/**
 * Resolved Settings — shared types and defaults for the tenant/school settings
 * precedence chain. Consumed by Shell (provider) and MFEs (consumers).
 *
 * Precedence: School Configuration → School Entity → Tenant Settings → SYSTEM_DEFAULTS
 */

// ============================================================================
// TYPES
// ============================================================================

export interface ResolvedSettings {
  /** For display only. Writes send `currency` only when `currencyConfigured` is true. */
  currency: string
  /**
   * True when `currency` is the school's own setting, false when it is the
   * SYSTEM_DEFAULTS seed. A money row written in a guessed currency cannot be
   * corrected, so requests never send the seed.
   */
  currencyConfigured?: boolean
  timezone: string
  /** The workspace settings couldn't be read, so `timezone` is a stand-in: show no time from it. */
  unread?: boolean
  dateFormat: string
  timeFormat: '12h' | '24h'
  calendarSystem: 'gregorian' | 'bikram_sambat'
  enableDualDateDisplay: boolean
  numberFormat: 'south_asian' | 'international'
  locale: string
  weekStartsOn: 'sunday' | 'monday'
}

// ============================================================================
// SYSTEM DEFAULTS — final fallback when nothing else is configured
// ============================================================================

export const SYSTEM_DEFAULTS: ResolvedSettings = {
  currency: 'USD',
  currencyConfigured: false,
  timezone: 'UTC',
  dateFormat: 'MM/DD/YYYY',
  timeFormat: '12h',
  calendarSystem: 'gregorian',
  enableDualDateDisplay: false,
  numberFormat: 'international',
  locale: 'en-US',
  weekStartsOn: 'sunday',
}
