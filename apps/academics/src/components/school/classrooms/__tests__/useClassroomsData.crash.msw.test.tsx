/**
 * uat crash (org admin, Teacher, Principal on /academics/classrooms): the
 * page's count of the year's classrooms loaded (113 live of 116) but the
 * Classrooms tab showed "Something went wrong". The tab's own secondary read,
 * the courses list, answered a page without `items`; flattenCoursePages turned
 * it into an undefined course and `c.courseId` threw while building the rows.
 * Over MSW with the real hooks, inside the tab's error boundary: a page without
 * items is empty, null rows are dropped, and a failed courses read leaves the
 * grade levels unknown while every classroom still lists.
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
vi.mock('@edforge/config/school-context-channel', () => ({
  getSchoolContext: () => ({ resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian' } }),
  onSchoolChange: () => () => undefined,
}))

import { useClassroomsData } from '../useClassroomsData'
import { TabErrorBoundary } from '../../../common/TabErrorBoundary'

const SCHOOL = 'sch-1'
const COUNT = 116
const SECTIONS = Array.from({ length: COUNT }, (_, i) => ({
  sectionId: `sec-${i}`,
  sectionName: `Room ${i}`,
  sectionNumber: 'A',
  courseId: `course-${i % 13}`,
  primaryTeacherId: `staff-${i}`,
  primaryTeacherName: `Teacher ${i}`,
  currentEnrollment: 5,
  maxEnrollment: 30,
  isActive: i < 113,
}))
const COURSES = Array.from({ length: 13 }, (_, i) => ({ courseId: `course-${i}`, courseName: `Course ${i}`, gradeLevels: [String(i + 1)] }))

beforeEach(() => {
  server.use(
    http.get('*/schools/:schoolId/academic-years', () =>
      HttpResponse.json([{ yearId: 'y83', name: '2083', isCurrent: true, startDate: '2026-04-14', endDate: '2027-04-13' }]),
    ),
    http.get('*/schools/:schoolId/academic-years/:yearId/grading-periods', () =>
      HttpResponse.json([{ termId: 't2', name: 'Second term', startDate: '2026-08-16', endDate: '2026-12-31', sequence: 2, isCurrent: true }]),
    ),
    http.get('*/academics/sections', ({ request }) =>
      new URL(request.url).searchParams.get('cursor') === 'p2'
        ? HttpResponse.json({ items: SECTIONS.slice(100), hasMore: false })
        : HttpResponse.json({ items: SECTIONS.slice(0, 100), hasMore: true, lastEvaluatedKey: 'p2' }),
    ),
    http.get('*/academics/sections/summary', ({ request }) =>
      HttpResponse.json({
        schoolId: SCHOOL,
        date: new URL(request.url).searchParams.get('date'),
        termId: 't2',
        isSchoolDay: true,
        items: SECTIONS.filter((s) => s.isActive).map((s) => ({ sectionId: s.sectionId, studentCount: 5, attendance: { recordedCount: 0, byStatus: {}, state: 'not_started' }, gradebook: null })),
      }),
    ),
    http.get('*/academics/grading-policies', () => HttpResponse.json({ items: [], hasMore: false })),
    http.get('*/schools/:schoolId/staff', () => HttpResponse.json({ items: [], hasMore: false })),
    http.get('*/schools/:schoolId/calendar-dates/*', () => HttpResponse.json({ items: [] })),
  )
})
afterEach(() => {
  cleanup()
  server.resetHandlers()
})

function Probe() {
  const data = useClassroomsData(SCHOOL, undefined, undefined, undefined, { summary: true })
  if (data.isLoading) return <p>loading</p>
  const graded = data.rows.filter((r) => r.grades.length > 0).length
  return <p>{`classrooms ${data.rows.length} · open ${data.rows.filter((r) => r.isActive).length} · with grades ${graded}`}</p>
}

function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <TabErrorBoundary tabName="Classrooms">
        <Probe />
      </TabErrorBoundary>
    </QueryClientProvider>,
  )
}

describe('Classrooms tab at 116 classrooms survives what crashed it on uat', () => {
  it('the courses read answers without items: every classroom lists, grade levels unknown, no error state', async () => {
    server.use(http.get('*/academics/courses', () => HttpResponse.json({})))
    show()
    expect(await screen.findByText(`classrooms ${COUNT} · open 113 · with grades 0`)).toBeInTheDocument()
    expect(screen.queryByText('Something went wrong')).not.toBeInTheDocument()
  })

  it('null course rows and a courses page without items are dropped; the rest give their grade levels', async () => {
    let page = 0
    server.use(
      http.get('*/academics/courses', () => {
        page += 1
        return page === 1 ? HttpResponse.json({ items: [null, ...COURSES, null], hasMore: true, lastEvaluatedKey: 'c2' }) : HttpResponse.json({ hasMore: false })
      }),
    )
    show()
    expect(await screen.findByText(`classrooms ${COUNT} · open 113 · with grades ${COUNT}`)).toBeInTheDocument()
  })

  it('null classroom rows and a sections page without items are dropped', async () => {
    server.use(
      http.get('*/academics/courses', () => HttpResponse.json({ items: COURSES, hasMore: false })),
      http.get('*/academics/sections', ({ request }) =>
        new URL(request.url).searchParams.get('cursor') === 'p2'
          ? HttpResponse.json({ hasMore: false })
          : HttpResponse.json({ items: [null, ...SECTIONS, null], hasMore: true, lastEvaluatedKey: 'p2' }),
      ),
    )
    show()
    expect(await screen.findByText(`classrooms ${COUNT} · open 113 · with grades ${COUNT}`)).toBeInTheDocument()
  })

  it('a failed courses read: every classroom still lists, grade levels unknown', async () => {
    server.use(http.get('*/academics/courses', () => HttpResponse.json({ message: 'boom' }, { status: 500 })))
    show()
    expect(await screen.findByText(`classrooms ${COUNT} · open 113 · with grades 0`)).toBeInTheDocument()
  })
})
