/**
 * #1100: Today counts the classrooms in the server's sections summary; the
 * Classrooms page counts its open rows. Both must be the same set: a classroom
 * that is closed, inactive or has no course is in neither.
 */
import { describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useClassroomsData } from '../useClassroomsData'
import { filterClassrooms } from '../../../../lib/school/classrooms'

const DAY = '2026-11-30'

vi.mock('@edforge/config/school-context-channel', () => ({ getSchoolContext: () => ({ resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian' } }) }))
vi.mock('@edforge/date-utils', async (importOriginal) => ({ ...(await importOriginal<object>()), schoolToday: () => DAY }))

const base = { sectionNumber: '1', primaryTeacherId: 't1', currentEnrollment: 3, maxEnrollment: 30 }
const SECTIONS = [
  { ...base, sectionId: 'open-a', courseId: 'c1', sectionName: 'A', isActive: true },
  { ...base, sectionId: 'open-b', courseId: 'c1', sectionName: 'B', isActive: true, status: 'open' },
  { ...base, sectionId: 'open-legacy-flag', courseId: 'c1', sectionName: 'C', isActive: 'true' },
  { ...base, sectionId: 'closed', courseId: 'c1', sectionName: 'D', isActive: true, status: 'closed' },
  { ...base, sectionId: 'no-course', sectionName: 'E', isActive: true },
  { ...base, sectionId: 'inactive', courseId: 'c1', sectionName: 'F', isActive: false },
]
const SUMMARY_IDS = ['open-a', 'open-b', 'open-legacy-flag']

function respond(url: string): unknown {
  if (url.endsWith('/academic-years')) return [{ yearId: 'y1', name: '2083', isCurrent: true, startDate: '2026-04-14', endDate: '2027-04-13' }]
  if (url.endsWith('/grading-periods')) return [{ termId: 't1', name: 'First term', startDate: '2026-04-14', endDate: '2027-01-14', sequence: 1, isCurrent: true }]
  if (url === '/academics/sections') return { items: SECTIONS, hasMore: false }
  if (url === '/academics/courses') return { items: [{ courseId: 'c1', courseName: 'Science', gradeLevels: ['5'] }], hasMore: false }
  if (url.includes('/calendar-dates')) return { items: [{ date: DAY, isInstructionalDay: true }] }
  if (url === '/academics/sections/summary')
    return {
      isSchoolDay: true,
      items: SUMMARY_IDS.map((sectionId) => ({
        sectionId,
        studentCount: 3,
        primaryTeacherName: 'Ramesh',
        attendance: { recordedCount: 0, byStatus: {}, state: 'not_started' },
        gradebook: { gradedStudentCount: 0, finalizedCount: 0, passingCount: 0, averagePercentage: null },
      })),
    }
  if (url.includes('grading-polic')) return [{ policyName: 'Standard', isDefault: true, minimumPassingGrade: 35, letterGrades: [] }]
  return { items: [] }
}

vi.mock('../../../../lib/api', () => {
  const apiGet = vi.fn(async (url: string) => respond(url))
  const refuse = vi.fn(async () => {
    throw new Error('no writes here')
  })
  return { apiGet, apiPost: refuse, apiPut: refuse, apiPatch: refuse, apiDelete: refuse, api: { get: vi.fn(), post: refuse, put: refuse, patch: refuse, delete: refuse } }
})

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
}

describe('the Classrooms count and the sections summary (#1100)', () => {
  it('counts the same open classrooms the summary lists, leaving out closed, inactive and course-less ones', async () => {
    const { result } = renderHook(() => useClassroomsData('school-1', undefined, undefined, undefined, { summary: true }), { wrapper })
    await waitFor(() => expect(result.current.summaryItems).not.toBeNull())
    await waitFor(() => expect(result.current.rows).toHaveLength(SECTIONS.length))

    const open = filterClassrooms(result.current.rows, { status: 'active' }).map((r) => r.id).sort()
    expect(open).toEqual([...SUMMARY_IDS].sort())
    expect(open).toHaveLength(result.current.summaryItems!.length)
    expect(filterClassrooms(result.current.rows, { status: 'closed' }).map((r) => r.id).sort()).toEqual(['closed', 'inactive', 'no-course'])
  })
})
