/**
 * The school's year in one read: each day and whether school is open, the
 * holidays and events with their dates, the terms, the exams and the fee
 * dates. Every feed and hook here reads it from the cache, so moving through
 * the weeks asks the server nothing.
 */
import type { CalendarBlockListResponseDto, SchoolCalendarResponseDto } from '@aibrains/shared-types'
import { readApiError } from '@edforge/api-client'
import type { QueryClient } from '@tanstack/react-query'
import { apiGet } from '../../../lib/api'

export type SchoolYear = Omit<SchoolCalendarResponseDto, 'calendarSystem' | 'months' | 'instructionalDays' | 'schoolId'>

const FIVE_MINUTES = 5 * 60 * 1000
const BLOCK_PAGE = 200
const BLOCK_PAGES = 5

const schoolYearKey = (schoolId: string) => ['calendar', 'school-year', schoolId] as const

/** A server that keeps the calendar's days to those who take attendance still gives everyone its holidays and events. */
async function blocksAlone(schoolId: string, signal?: AbortSignal): Promise<SchoolYear> {
  const blocks: NonNullable<SchoolYear['blocks']> = []
  let cursor: string | undefined
  for (let page = 0; page < BLOCK_PAGES; page++) {
    const read = await apiGet<CalendarBlockListResponseDto>('/calendar-blocks', { schoolId, limit: BLOCK_PAGE, ...(cursor && { cursor }) }, { signal })
    blocks.push(...read.items)
    if (!read.hasMore || !read.cursor) break
    cursor = read.cursor
  }
  return { academicYearId: '', startDate: '', endDate: '', schoolWeek: [], days: [], blocks }
}

/** Null when the school has no current year: there is nothing to show yet, and nothing has failed. */
async function readSchoolYear(schoolId: string, signal?: AbortSignal): Promise<SchoolYear | null> {
  try {
    const year = await apiGet<SchoolCalendarResponseDto>('/academics/attendance/school-calendar', { schoolId, include: 'blocks,terms,exams,fees' }, { signal })
    // Every reader walks the days: a reply without them is a read that failed, not a year to draw.
    if (!Array.isArray(year?.days)) throw new Error('The school calendar came back without its days')
    return year
  } catch (error) {
    const { status } = readApiError(error)
    if (status === 404) return null
    if (status === 403) return blocksAlone(schoolId, signal)
    throw error
  }
}

export const schoolYearQuery = (schoolId: string) => ({
  queryKey: schoolYearKey(schoolId),
  queryFn: ({ signal }: { signal?: AbortSignal }) => readSchoolYear(schoolId, signal),
  staleTime: FIVE_MINUTES,
  refetchOnWindowFocus: false,
})

export const schoolYearOf = (client: QueryClient, schoolId: string) => client.fetchQuery(schoolYearQuery(schoolId))
