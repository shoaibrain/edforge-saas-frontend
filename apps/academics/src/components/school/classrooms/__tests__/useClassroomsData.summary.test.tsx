/**
 * NET-1 (#752): the Classrooms list reads every classroom's student count,
 * the day's attendance and the term's marks from one
 * `GET /academics/sections/summary`, never a roster, a gradebook or a day's
 * records per classroom. Every request goes through the mocked API client, so
 * the test counts what the screen would send.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useClassroomsData } from '../useClassroomsData'

const DAY = '2026-11-30'
const CLASSROOMS = 40

const io = vi.hoisted(() => ({ calls: [] as { url: string; params?: Record<string, unknown> }[], live: null as null | { isSchoolDay: boolean | null; coTeacher: boolean } }))

vi.mock('@edforge/config/school-context-channel', () => ({ getSchoolContext: () => ({ resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian' } }) }))
vi.mock('@edforge/date-utils', async (importOriginal) => ({ ...(await importOriginal<object>()), schoolToday: () => DAY }))

const section = (i: number) => ({
  sectionId: `s${i}`,
  courseId: i === 0 ? 'c-ukg' : 'c-5',
  sectionName: `Room ${i}`,
  sectionNumber: '1',
  primaryTeacherId: 't1',
  ...(io.live?.coTeacher && i === 4 ? { coTeacherIds: ['t2'] } : {}),
  isActive: true,
  currentEnrollment: 3,
  maxEnrollment: 30,
})

function respond(url: string, params?: Record<string, unknown>): unknown {
  if (url.endsWith('/academic-years')) return [{ yearId: 'y1', name: '2083', isCurrent: true, startDate: '2026-04-14', endDate: '2027-04-13' }]
  // With the live summary, grades are due soon, so the finalize window is open.
  if (url.endsWith('/grading-periods')) return [{ termId: 't1', name: 'First term', startDate: '2026-04-14', endDate: '2027-01-14', sequence: 1, isCurrent: true, ...(io.live ? { gradesDueDate: '2026-12-10' } : {}) }]
  if (url === '/academics/sections') return { items: Array.from({ length: CLASSROOMS }, (_, i) => section(i)), hasMore: false }
  if (url === '/academics/courses') return { items: [{ courseId: 'c-ukg', courseName: 'World Around Us', gradeLevels: ['UKG'] }, { courseId: 'c-5', courseName: 'Science', gradeLevels: ['5'] }], hasMore: false }
  if (url.includes('/calendar-dates')) return { items: [{ date: DAY, isInstructionalDay: true }] }
  if (url === '/academics/sections/summary' && io.live)
    return {
      schoolId: params?.schoolId,
      date: params?.date,
      termId: params?.termId ?? null,
      isSchoolDay: io.live.isSchoolDay,
      items: Array.from({ length: CLASSROOMS }, (_, i) => ({
        sectionId: `s${i}`,
        studentCount: 3,
        primaryTeacherName: 'Ramesh Adhikari',
        courseName: 'Science',
        attendance: { recordedCount: 0, byStatus: {}, state: 'not_started' },
        gradebook:
          i === 1
            ? { gradedStudentCount: 3, finalizedCount: 0, passingCount: 3, averagePercentage: 80, assessmentCount: 2, totalCells: 6, enteredCells: 6, blankCount: 0, zeroOnEverythingCount: 0, ready: true }
            : i === 2
              ? { gradedStudentCount: 3, finalizedCount: 0, passingCount: 2, averagePercentage: 40, assessmentCount: 2, totalCells: 6, enteredCells: 4, blankCount: 2, zeroOnEverythingCount: 1, ready: false }
              : { gradedStudentCount: 0, finalizedCount: 0, passingCount: 0, averagePercentage: null, assessmentCount: 0, totalCells: 0, enteredCells: 0, blankCount: 0, zeroOnEverythingCount: 0, ready: false },
      })),
    }
  if (url === '/academics/sections/summary')
    return {
      schoolId: params?.schoolId,
      date: params?.date,
      termId: params?.termId ?? null,
      items: Array.from({ length: CLASSROOMS }, (_, i) => ({
        sectionId: `s${i}`,
        studentCount: 3,
        attendance: { recordedCount: i === 1 ? 3 : i === 2 ? 1 : 0, byStatus: {}, state: i === 1 ? 'complete' : i === 2 ? 'in_progress' : 'not_started' },
        gradebook: i <= 2 ? { gradedStudentCount: 2, finalizedCount: 0, passingCount: 1, averagePercentage: 57.5 } : { gradedStudentCount: 0, finalizedCount: 0, passingCount: 0, averagePercentage: null },
      })),
    }
  if (url.includes('grading-polic')) return [{ policyName: 'Standard', isDefault: true, minimumPassingGrade: 35, letterGrades: [] }]
  return { items: [] }
}

vi.mock('../../../../lib/api', () => {
  const apiGet = vi.fn(async (url: string, params?: Record<string, unknown>) => {
    io.calls.push({ url, params })
    return respond(url, params)
  })
  const refuse = vi.fn(async () => {
    throw new Error('no writes here')
  })
  return { apiGet, apiPost: refuse, apiPut: refuse, apiPatch: refuse, apiDelete: refuse, api: { get: vi.fn(), post: refuse, put: refuse, patch: refuse, delete: refuse } }
})

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
}

afterEach(() => {
  io.calls = []
  io.live = null
})

describe('useClassroomsData with the sections summary (NET-1)', () => {
  it('reads the classrooms with one summary request and no per-classroom reads', async () => {
    const { result } = renderHook(() => useClassroomsData('school-1', undefined, undefined, undefined, { summary: true }), { wrapper })
    await waitFor(() => expect(result.current.rows).toHaveLength(CLASSROOMS))
    await waitFor(() => expect(result.current.rows.every((r) => r.marks !== null)).toBe(true))
    await new Promise((r) => setTimeout(r, 50))

    const urls = io.calls.map((c) => c.url)
    const summaries = io.calls.filter((c) => c.url === '/academics/sections/summary')
    expect(summaries).toHaveLength(1)
    expect(summaries[0].params).toMatchObject({ schoolId: 'school-1', academicYearId: 'y1', termId: 't1', date: DAY })
    expect(urls.filter((u) => /\/sections\/[^/]+\/students|\/roster/.test(u))).toEqual([])
    expect(urls.filter((u) => u.startsWith('/academics/grades/section') || /\/grades\/section\//.test(u))).toEqual([])
    expect(urls.filter((u) => u === '/academics/section-attendance')).toEqual([])
    // Years, classrooms, courses, staff, calendar day, policies, terms and the summary: a fixed count, whatever the number of classrooms.
    expect(io.calls.length).toBeLessThanOrEqual(8)
  })

  it('keeps the figures: the day state from the recorded count, the marks from the term figures', async () => {
    const { result } = renderHook(() => useClassroomsData('school-1', undefined, undefined, undefined, { summary: true }), { wrapper })
    await waitFor(() => expect(result.current.rows).toHaveLength(CLASSROOMS))
    await waitFor(() => expect(result.current.rows.every((r) => r.marks !== null)).toBe(true))
    const row = (id: string) => result.current.rows.find((r) => r.id === id)!

    expect(row('s1').today).toMatchObject({ state: 'taken', recorded: 3, total: 3 })
    expect(row('s2').today).toMatchObject({ state: 'in_progress', recorded: 1, total: 3 })
    expect(row('s3').today).toMatchObject({ state: 'not_taken', recorded: 0, total: 3 })

    expect(row('s1').marks).toMatchObject({ graded: 2, classAverage: 57.5, belowPass: 1, unmarked: 1, fromSummary: true })
    // Pre-primary is never judged pass or fail.
    expect(row('s0').prePrimary).toBe(true)
    expect(row('s0').marks?.belowPass).toBeNull()
    expect(row('s3').marks).toMatchObject({ graded: 0, status: 'not_started' })

    // The detail maps stay empty: nothing was read per classroom.
    expect(result.current.rosters.size).toBe(0)
    expect(result.current.books.size).toBe(0)
    expect(result.current.dayRecords.size).toBe(0)
  })
})

describe('useClassroomsData with the gradebook counts, names and school-day flag (#867)', () => {
  const settle = async (result: { current: ReturnType<typeof useClassroomsData> }) => {
    await waitFor(() => expect(result.current.rows).toHaveLength(CLASSROOMS))
    await waitFor(() => expect(result.current.rows.every((r) => r.marks !== null)).toBe(true))
    await new Promise((r) => setTimeout(r, 50))
  }

  it('takes the fill counts and ready from the summary, with no calendar or staff read', async () => {
    io.live = { isSchoolDay: true, coTeacher: false }
    const { result } = renderHook(() => useClassroomsData('school-1', undefined, undefined, undefined, { attendance: false, summary: true }), { wrapper })
    await settle(result)
    const row = (id: string) => result.current.rows.find((r) => r.id === id)!

    expect(row('s1').marks).toMatchObject({ assessments: 2, entered: 6, cells: 6, blanks: 0, zeroCount: 0, status: 'ready' })
    expect(row('s1').marks?.fromSummary).toBeUndefined()
    expect(row('s2').marks).toMatchObject({ assessments: 2, entered: 4, cells: 6, blanks: 2, zeroCount: 1, belowPass: 1, status: 'marking' })
    expect(row('s3').marks).toMatchObject({ assessments: 0, status: 'not_started' })
    expect(row('s1').teacherName).toBe('Ramesh Adhikari')
    expect(result.current.todayKind).toBe('school')

    const urls = io.calls.map((c) => c.url)
    expect(urls.filter((u) => u.includes('/calendar-dates'))).toEqual([])
    expect(urls.filter((u) => u.endsWith('/staff'))).toEqual([])
    expect(urls.filter((u) => /\/grades\/section\/|\/students$/.test(u))).toEqual([])
    // Years, classrooms, courses, policies, terms and the summary.
    expect(io.calls).toHaveLength(6)
  })

  it('reads a day off from the summary', async () => {
    io.live = { isSchoolDay: false, coTeacher: false }
    const { result } = renderHook(() => useClassroomsData('school-1', undefined, undefined, undefined, { summary: true }), { wrapper })
    await settle(result)
    expect(result.current.todayKind).toBe('no_school')
    expect(io.calls.filter((c) => c.url.includes('/calendar-dates'))).toEqual([])
  })

  it('reads the calendar day when the summary cannot say, and staff for a co-teacher', async () => {
    io.live = { isSchoolDay: null, coTeacher: true }
    const { result } = renderHook(() => useClassroomsData('school-1', undefined, undefined, undefined, { summary: true }), { wrapper })
    await settle(result)
    await waitFor(() => expect(io.calls.some((c) => c.url.includes('/calendar-dates'))).toBe(true))
    await waitFor(() => expect(io.calls.some((c) => c.url.endsWith('/staff'))).toBe(true))
    expect(result.current.todayKind).toBe('school')
  })
})
