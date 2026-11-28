/** Helpers the school-year steps share (moved from the old AcademicSetupTab). */
import { academicYearLabel } from '@edforge/date-utils'
import type { CreateAcademicYearDto } from '@aibrains/shared-types'
import type { CreateGradingPeriodDto, GradingPeriod } from '@/services/tenant.service'
import type { DayOfWeek } from '@/utils/localeDefaults'

export const DAY_LABELS: { key: DayOfWeek; short: string }[] = [
  { key: 'sunday', short: 'S' },
  { key: 'monday', short: 'M' },
  { key: 'tuesday', short: 'T' },
  { key: 'wednesday', short: 'W' },
  { key: 'thursday', short: 'T' },
  { key: 'friday', short: 'F' },
  { key: 'saturday', short: 'S' },
]

// Extended type for create with grading periods
export interface CreateAcademicYearWithTerms extends CreateAcademicYearDto {
  schoolId: string
  generatedTerms?: CreateGradingPeriodDto[]
}

/**
 * Period count for a bell-schedule row, tolerant of the field shapes the API
 * returns (`periodCount`, or the `classPeriods` / `periods` arrays). Single
 * source for the C.4/C.5 "real default" predicate so the step-completion check
 * and the placeholder chip can't drift apart.
 */
export function getPeriodCount(schedule: any): number {
  return schedule.periodCount ?? schedule.classPeriods?.length ?? schedule.periods?.length ?? 0
}

/** A grading period belongs to a term by its back-reference, or by the term listing it. */
export function pairsWith(session: { academicSessionId?: string; gradingPeriodIds?: string[] }, gp: GradingPeriod): boolean {
  return (!!gp.academicSessionId && gp.academicSessionId === session.academicSessionId) || !!session.gradingPeriodIds?.includes(gp.id)
}

/** The name people say for a year ("2083"), never a generated slug like "2083-academic-year". */
export function yearName(year: { name?: string; startDate?: string; endDate?: string } | null | undefined, calendar?: string): string {
  if (!year) return ''
  return academicYearLabel(year, calendar) || year.name || ''
}
