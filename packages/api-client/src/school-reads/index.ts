/**
 * School-wide reads every module needs, with one query key and one stale
 * time each (S4-01, L-13). The shell context reads them at boot; a module
 * that reads them again under the same key gets the cache, not a second
 * request. Every reader sends the server's response as it is, and reads a
 * 404 on the current year as null (no year is current yet).
 */

/** How long a school's current year and configuration stay fresh, everywhere. */
export const SCHOOL_READ_STALE_MS = 10 * 60 * 1000

/** GET /schools/:schoolId/academic-years/current */
export const currentAcademicYearKey = (schoolId: string | null | undefined) => ['currentAcademicYear', schoolId] as const

/** GET /schools/:schoolId/configuration */
export const schoolConfigurationKey = (schoolId: string | null | undefined) => ['schoolConfiguration', schoolId] as const

export { schoolProfileKey, useSchoolEnabledGradeOptions, type SchoolGradeOption, type SchoolGradeOptions } from './grade-options'
