/**
 * The reads behind a parent's Today that are not one child's card: the
 * children (and whether the parent may see each one), the school's days around
 * today, and the parent meeting day with what is booked.
 */
import { useMemo } from 'react'
import { useQueries, useQuery } from '@tanstack/react-query'
import type { StudentListResponseDto, StudentResponseDto } from '@aibrains/shared-types'
import { readApiError } from '@edforge/api-client'
import { useMeetingDays, useMeetingTimes } from '@edforge/api-client/hooks'
import { addIsoDays } from '@edforge/date-utils'
import { apiGet } from '../../../lib/api'
import { retryUnlessRoleRefused, roleRequest } from '../../../lib/portal-role'
import { getCalendarDates } from '../../../services/calendar.service'
import { datesBetween, readerRestricted, type Booking, type FamilyDay, type Kid } from './model/parent-today'

export interface ChildOfMine extends Kid {
  lastName: string
  section?: string
}

/** `checking`: not yet known whether the parent may see this child. `failed`: it couldn't be checked, so nothing of theirs is shown. */
export type ChildAccess =
  | { state: 'checking' | 'ok'; child: ChildOfMine }
  | { state: 'failed'; child: ChildOfMine; retry: () => void }

type Row = StudentListResponseDto['items'][number]

async function readChildren(schoolId: string): Promise<Row[]> {
  const read = (include?: 'classSection') =>
    apiGet<StudentListResponseDto>('/academics/students', { schoolId, limit: 50, ...(include && { include }) }, roleRequest('Parent'))
  try {
    return (await read('classSection')).items ?? []
  } catch (error) {
    // The class letter is behind a switch of its own; the children aren't.
    if (readApiError(error).code !== 'STUDENT_CLASS_SECTION_DISABLED') throw error
    return (await read()).items ?? []
  }
}

/** The parent's own children, less any the school restricts them from. */
export function useMyChildren(schoolId: string) {
  const list = useQuery({
    queryKey: ['parent-today', 'children', schoolId],
    queryFn: () => readChildren(schoolId),
    staleTime: 10 * 60_000,
    retry: retryUnlessRoleRefused,
  })
  const rows = list.data ?? []
  const records = useQueries({
    queries: rows.map((s) => ({
      queryKey: ['parent-today', 'child', schoolId, s.studentId],
      queryFn: () => apiGet<StudentResponseDto>(`/academics/students/${s.studentId}`, { schoolId }, roleRequest('Parent')),
      staleTime: 10 * 60_000,
      retry: retryUnlessRoleRefused,
    })),
  })

  const children: ChildAccess[] = rows.flatMap((s, i): ChildAccess[] => {
    const record = records[i]
    const child: ChildOfMine = { studentId: s.studentId, firstName: s.firstName, lastName: s.lastName, gradeLevel: s.currentGradeLevel, section: s.classSection }
    if (record?.data) return readerRestricted(record.data.guardians) ? [] : [{ state: 'ok', child }]
    if (record?.isError) return [{ state: 'failed', child, retry: () => void record.refetch() }]
    return [{ state: 'checking', child }]
  })

  return {
    children,
    isLoading: list.isLoading,
    error: list.error,
    refetch: () => void list.refetch(),
  }
}

/** How far back to look for a run of exams already under way, and how far ahead is "coming up". */
const BACK = 7
const AHEAD = 6

export function useFamilyDays(schoolId: string, today: string) {
  const from = addIsoDays(today, -BACK)
  const until = addIsoDays(today, AHEAD)
  const query = useQuery({
    queryKey: ['calendar-dates', schoolId, from, until],
    queryFn: () => getCalendarDates(schoolId, { startDate: from, endDate: until, limit: 100 }),
    staleTime: 5 * 60_000,
  })
  return useMemo(() => {
    const read = new Map((query.data?.items ?? []).map((d) => [d.date.slice(0, 10), d]))
    const days: FamilyDay[] = datesBetween(from, until).map((date) => ({ date, events: read.get(date)?.calendarEvents ?? [] }))
    const todays = read.get(today)
    return {
      days,
      until,
      schoolDay: !!todays && todays.isInstructionalDay && !todays.isHoliday,
      isLoading: query.isLoading,
      isError: query.isError,
      retry: () => void query.refetch(),
    }
  }, [query, from, until, today])
}

/** The parent meeting on `date`, and the time booked for one of these children. */
export function useParentMeeting(schoolId: string, today: string, until: string, studentIds: readonly string[]): Booking | undefined {
  const meetings = useMeetingDays(schoolId, today, { role: 'Parent', canRead: studentIds.length > 0 })
  const day = meetings.state === 'ready' ? meetings.data?.items.find((m) => m.status !== 'draft' && m.date <= until) : undefined
  const times = useMeetingTimes(schoolId, day?.ptmId ?? '', { role: 'Parent', canRead: !!day })
  if (!day || times.state !== 'ready') return undefined
  const booked = times.data?.items.find((t) => !!t.bookedStudentId && studentIds.includes(t.bookedStudentId))
  return { date: day.date, ...(booked && { time: booked.startTime, location: booked.location }) }
}
