import type { SectionTimetableRangeResponseDto } from '@aibrains/shared-types'
import { apiGet } from '../lib/api'
import type { SectionTimetableResponseDto } from '@edforge/types/scheduling'

export const SCHOOL_TIMETABLE_PAGE = 200

/**
 * GET /academics/sections?view=timetable&scope=school: one page of the whole school's day.
 * `nextCursor` is an offset into the day, so pages are only valid as one run from the first.
 */
export async function getSchoolTimetablePage(
  schoolId: string,
  date: string,
  cursor?: string
): Promise<SectionTimetableResponseDto> {
  return apiGet<SectionTimetableResponseDto>('/academics/sections', {
    view: 'timetable',
    schoolId,
    date,
    scope: 'school',
    limit: SCHOOL_TIMETABLE_PAGE,
    ...(cursor && { cursor }),
  })
}

export type { TimetableOccurrenceDto as TimetableRangeItem } from '@aibrains/shared-types'
export type TimetableRange = SectionTimetableRangeResponseDto

/**
 * GET /academics/sections?view=timetable&from=&to=&scope=: the days of a range, paged by days
 * (edforge#1770, behind acadSectionsSetup). Re-read from the first page after any write.
 */
export async function getTimetableRange(
  schoolId: string,
  range: { from: string; to: string; scope: TimetableRange['scope']; academicYearId?: string; days?: number },
  cursor?: string,
): Promise<TimetableRange> {
  return apiGet<TimetableRange>('/academics/sections', {
    view: 'timetable',
    schoolId,
    from: range.from,
    to: range.to,
    scope: range.scope,
    ...(range.academicYearId && { academicYearId: range.academicYearId }),
    ...(range.days && { limit: range.days }),
    ...(cursor && { cursor }),
  })
}
