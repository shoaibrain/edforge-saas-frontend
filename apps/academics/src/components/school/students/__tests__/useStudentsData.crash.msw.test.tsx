/**
 * uat crash (Teacher, Principal, Accountant on /academics/students): a list
 * page without `items` put an undefined row in the roster and reading its
 * attendanceRate threw, so the tab showed "Something went wrong". Over MSW
 * with the real hooks, inside the tab's error boundary: a page without items
 * is empty, null rows are dropped, a 404 for the attendance include reads the
 * list again without it (the rate is unknown, the list still shows), and a
 * failed families read leaves the family figures unknown.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import type { SetupServerApi } from 'msw/node'

const SERVER_MODULE = '../../../../../../../test-utils/mocks/server'
const { server } = (await import(/* @vite-ignore */ SERVER_MODULE)) as { server: SetupServerApi }

const TOKEN = `e30.${btoa(JSON.stringify({ 'custom:tenantId': 'ten-1' }))}.sig`
vi.mock('@edforge/auth', () => ({ getIdToken: async () => TOKEN, isSigningOut: () => false, onUnauthorized: async () => undefined }))
vi.mock('@edforge/abac', async () => {
  const { createContext } = await import('react')
  return {
    usePermission: () => true,
    useResourcePermissions: () => ({ create: false }),
    ABACContext: createContext({ user: { globalRole: 'User', assignments: { 'sch-1': 'Principal' } }, isFullAccess: false }),
  }
})
vi.mock('@edforge/config/school-context-channel', () => ({
  getSchoolContext: () => ({ resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian' } }),
  onSchoolChange: () => () => undefined,
}))
vi.mock('../../../../hooks/useAcademicsOverview', () => ({ useAcademicsOverview: () => ({ todayAttendanceSummary: null }) }))
vi.mock('../../../../hooks/useYearLabel', () => ({ useYearLabel: () => () => '2083', useYearFileLabel: () => () => '2083' }))

import { useStudentsData } from '../useStudentsData'
import { TabErrorBoundary } from '../../../common/TabErrorBoundary'

const SCHOOL = 'sch-1'
const SECTIONS = Array.from({ length: 116 }, (_, i) => ({ sectionId: `sec-${i}`, sectionName: `Room ${i}`, sectionNumber: 'A', isActive: i < 113 }))
const row = (i: number, withRate = true) => ({
  studentId: `stu-${i}`,
  firstName: `First${i}`,
  lastName: 'Last',
  currentGradeLevel: '5',
  status: 'active',
  guardians: [],
  sections: [{ sectionId: `sec-${i % 116}`, sectionName: `Room ${i % 116}`, sectionNumber: 'A' }],
  ...(withRate ? { attendanceRate: { studentId: `stu-${i}`, presentDays: 50, recordedDays: 60, rate: 83.3 } } : {}),
})

let studentIncludes: (string | null)[]
beforeEach(() => {
  studentIncludes = []
  server.use(
    http.get('*/schools/:schoolId/academic-years/current', () => HttpResponse.json({ yearId: 'y83', name: '2083', startDate: '2026-04-14', endDate: '2027-04-13' })),
    http.get('*/schools/:schoolId/academic-years/:yearId/grading-periods', () =>
      HttpResponse.json([{ termId: 't2', name: 'Second term', startDate: '2026-08-16', endDate: '2026-12-31', sequence: 2, isCurrent: true }]),
    ),
    http.get('*/academics/sections', () => HttpResponse.json({ items: SECTIONS, hasMore: false })),
    http.get('*/academics/students/duplicate-candidates', () => HttpResponse.json({ items: [], hasMore: false })),
    http.get('*/academics/schools/:schoolId/families', () => HttpResponse.json({ items: [], hasMore: false })),
  )
})
afterEach(() => {
  cleanup()
  server.resetHandlers()
})

function Probe() {
  const data = useStudentsData(SCHOOL)
  if (data.loading.roster) return <p>loading</p>
  return (
    <p>
      {`students ${data.students.length} · rates ${data.rates.size} · families ${data.familiesOn ? 'on' : 'unknown'}`}
    </p>
  )
}

function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <TabErrorBoundary tabName="Students">
        <Probe />
      </TabErrorBoundary>
    </QueryClientProvider>,
  )
}

describe('Students tab survives what crashed it on uat', () => {
  it('a page without items and null rows: the list renders, no error state', async () => {
    let page = 0
    server.use(
      http.get('*/academics/students', () => {
        page += 1
        return page === 1
          ? HttpResponse.json({ items: [null, row(1), null, row(2, false)], hasMore: true, lastEvaluatedKey: 'next', total: 2 })
          : HttpResponse.json({ hasMore: false })
      }),
    )
    show()
    expect(await screen.findByText('students 2 · rates 1 · families on')).toBeInTheDocument()
    expect(screen.queryByText('Something went wrong')).not.toBeInTheDocument()
  })

  it('a list answered without items at all: an empty list, no error state', async () => {
    server.use(http.get('*/academics/students', () => HttpResponse.json({})))
    show()
    expect(await screen.findByText('students 0 · rates 0 · families on')).toBeInTheDocument()
    expect(screen.queryByText('Something went wrong')).not.toBeInTheDocument()
  })

  it('a 404 for the attendance include: reads the list without it, the rate is unknown and the list renders', async () => {
    server.use(
      http.get('*/academics/students', ({ request }) => {
        const include = new URL(request.url).searchParams.get('include')
        studentIncludes.push(include)
        if (include?.includes('attendanceRate')) return HttpResponse.json({ statusCode: 404, message: 'Cannot GET' }, { status: 404 })
        return HttpResponse.json({ items: Array.from({ length: 40 }, (_, i) => row(i, false)), hasMore: false, total: 40 })
      }),
    )
    show()
    expect(await screen.findByText('students 40 · rates 0 · families on')).toBeInTheDocument()
    expect(studentIncludes).toEqual(['sections,attendanceRate', 'sections'])
  })

  it('a failed families read: the families figure is unknown and the list still renders', async () => {
    server.use(
      http.get('*/academics/students', () => HttpResponse.json({ items: Array.from({ length: 40 }, (_, i) => row(i)), hasMore: false, total: 40 })),
      http.get('*/academics/schools/:schoolId/families', () => HttpResponse.json({ message: 'boom' }, { status: 500 })),
    )
    show()
    expect(await screen.findByText('students 40 · rates 40 · families unknown')).toBeInTheDocument()
  })
})
