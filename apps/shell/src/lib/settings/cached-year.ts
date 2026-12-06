/**
 * The school's current year as a label ("2083"), read from the cache entry
 * the shell context already loads for the header school. Never fetches: a
 * settings row may name the year, but it must not add a request (S2-13).
 */
import { useQuery } from '@tanstack/react-query'
import { academicYearLabel, localDigits } from '@edforge/date-utils'
import type { SchoolRecord } from '@/services/tenant.service'
import { currentAcademicYearKey, type getCurrentAcademicYear } from '@/services/home.service'

type CurrentYear = Awaited<ReturnType<typeof getCurrentAcademicYear>>

export function useCachedYearLabel(school: SchoolRecord, schoolId: string, language: string): string | undefined {
  const year = useQuery<CurrentYear>({ queryKey: currentAcademicYearKey(schoolId), enabled: false }).data
  if (!year) return undefined
  const calendar = school.calendarSystem === 'gregorian' ? 'gregorian' : 'bikram_sambat'
  const label = academicYearLabel(year, calendar) || year.name
  return label ? localDigits(label, language) : undefined
}
