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
