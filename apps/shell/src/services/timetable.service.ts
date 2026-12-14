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

export interface TimetableRangeItem {
  date: string
  order: number
  classPeriodId: string
  periodName: string
  startTime: string
  endTime: string
  sectionId: string
  sectionName: string
  courseName: string | null
  room: string | null
  staff: unknown[]
  cover: unknown
  attendanceTaken: boolean | null
  /** A parent or student reading their children's classes. */
  studentId?: string
}

export interface TimetableRange {
  schoolId: string
  from: string
  to: string
  scope: 'me' | 'classes' | 'school'
  items: TimetableRangeItem[]
  nonSchoolDates: string[]
  nextCursor?: string
}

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
