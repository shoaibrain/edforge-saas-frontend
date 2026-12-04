/**
 * School Wizard Utilities
 *
 * Auto-generation helpers, DTO transformation, server-error mapping, and
 * re-exports for the school creation wizard.
 * Grade-level constants and school-type mappings are imported from @aibrains/shared-types.
 */

import type { CreateSchoolDto } from '@aibrains/shared-types'
import { getCountryConfig } from '@aibrains/shared-types'

// ============================================================================
// SERVER ERROR MAPPING
// ============================================================================

export const STEP_INDEX_BASIC = 0
export const STEP_INDEX_LOCATION = 1
export const STEP_INDEX_ORGANIZATION = 2

/**
 * Route a Zod error path (`['address', 'country']`) to the step index that
 * owns that field, so the wizard can navigate straight to the step where the
 * user can fix the error. Unknown paths default to Step 1 (Basic Info) —
 * the rare unmapped field will still be visible alongside the toast.
 */
export function fieldPathToStepIndex(path: string): number {
  if (/^(address|phone|email|website|academicCalendarType|institutionTelephones)(\.|$)/.test(path)) return STEP_INDEX_LOCATION
  if (/^localEducationAgencyId(\.|$)/.test(path)) return STEP_INDEX_ORGANIZATION
  return STEP_INDEX_BASIC
}

/**
 * The field a 409 from POST /schools is about: the short name and the
 * Government school ID carry an `errorCode`; a duplicate school code has none.
 */
export function conflictField(status: number | undefined, errorCode: unknown): 'schoolCode' | 'shortName' | 'emisSchoolCode' | null {
  if (status !== 409) return null
  if (errorCode === 'SHORT_NAME_DUPLICATE') return 'shortName'
  if (errorCode === 'DUPLICATE_IEMIS_CODE') return 'emisSchoolCode'
  return 'schoolCode'
}

/** Normalise a Zod error `path` (array of string/number) to a dotted string. */
export function flattenZodPath(path: unknown): string {
  if (!Array.isArray(path)) return typeof path === 'string' ? path : ''
  return path.filter((p) => p != null).map(String).join('.')
}

// Re-export canonical constants from shared-types for use by wizard steps
export {
  ORDERED_GRADES,
  GRADE_LEVEL_OPTIONS,
  SCHOOL_TYPE_OPTIONS,
  getDefaultGradeRange,
  validateSchoolTypeGradeRange,
  COUNTRY_OPTIONS,
  getCountryConfig,
} from '@aibrains/shared-types'

// ============================================================================
// SCHOOL DAYS DEFAULTS
// ============================================================================

/**
 * Returns default operating days for a school based on its calendar system.
 * Bikram Sambat (Nepal): Sunday–Friday [0,1,2,3,4,5]
 * Gregorian (default):   Monday–Friday [1,2,3,4,5]
 * Day numbers follow JS convention: 0 = Sunday, 6 = Saturday.
 */
export function getDefaultSchoolDays(calendarSystem: string): number[] {
  if (calendarSystem === 'bikram_sambat') {
    return [0, 1, 2, 3, 4, 5] // Sun–Fri
  }
  return [1, 2, 3, 4, 5] // Mon–Fri
}

// ============================================================================
// AUTO-GENERATION HELPERS
// ============================================================================

const SKIP_WORDS = new Set(['the', 'of', 'and', 'for', 'in', 'at', 'a', 'an'])

/** School codes are A–Z and 0–9: they go into student IDs and receipt numbers. */
export const SCHOOL_CODE_PATTERN = /^[A-Z0-9]+$/

/** Initials of the name's Latin words; '' when it has none (a name written in Devanagari), so the person types one. */
export function generateSchoolCode(name: string): string {
  if (!name || !name.trim()) return 'XX'

  // Split on spaces and hyphens, filter out articles/prepositions
  const words = name
    .replace(/-/g, ' ')
    .split(/\s+/)
    .map((w) => w.replace(/[^A-Za-z0-9]/g, ''))
    .filter((w) => w.length > 0)
  if (words.length === 0) return ''

  const significantWords = words.filter((w) => !SKIP_WORDS.has(w.toLowerCase()))
  const sourceWords = significantWords.length > 0 ? significantWords : words

  let code: string
  if (sourceWords.length === 1) {
    // Single word: take first 4 chars
    code = sourceWords[0].slice(0, 4).toUpperCase()
  } else {
    // Multiple words: take first char of each
    code = sourceWords
      .map((w) => w.charAt(0))
      .join('')
      .toUpperCase()
      .slice(0, 5)
  }

  // Ensure minimum 2 characters
  if (code.length < 2) {
    code = (name.replace(/[^a-zA-Z0-9]/g, '') + 'XX').slice(0, 2).toUpperCase()
  }

  return code
}

// ============================================================================
// DTO TRANSFORMATION
// ============================================================================

const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value !== '' ? value : undefined

/** The address fields of the chosen country only, so values typed under another country are not sent. */
function buildAddress(data: Record<string, unknown>): CreateSchoolDto['address'] | undefined {
  const street1 = text(data['address.street1'])
  if (!street1) return undefined
  const country = text(data['address.country']) ?? 'USA'
  const fields = getCountryConfig(country)
    .addressFields.filter((f) => f.key !== 'country')
    .map((f) => [f.key, text(data[`address.${f.key}`])])
  return { ...Object.fromEntries(fields), street1, country }
}

/**
 * Flat wizard data → CreateSchoolDto. Time zone and locale are never sent:
 * they belong to the organization's workspace (DR-003), and the server
 * derives them when they are absent.
 */
export function transformWizardDataToDto(data: Record<string, unknown>): CreateSchoolDto {
  return {
    name: data.name as string,
    schoolCode: data.schoolCode as string,
    emisSchoolCode: text(data.emisSchoolCode),
    shortName: text(data.shortName),
    schoolType: data.schoolType as CreateSchoolDto['schoolType'],
    gradeRange: {
      start: data['gradeRange.start'] as string,
      end: data['gradeRange.end'] as string,
    },
    phone: text(data.phone),
    email: text(data.email),
    website: text(data.website),
    address: buildAddress(data),
    academicCalendarType: text(data.academicCalendarType) as CreateSchoolDto['academicCalendarType'],
    calendarSystem: text(data.calendarSystem) as CreateSchoolDto['calendarSystem'],
    localEducationAgencyId: text(data.localEducationAgencyId),
  }
}
