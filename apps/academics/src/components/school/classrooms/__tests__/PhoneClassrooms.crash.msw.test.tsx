/**
 * uat crash on /academics/classrooms ("Something went wrong", PR #1420): the
 * courses read answered a page without `items` (or with null rows) and
 * flattenCoursePages turned it into an undefined course, so building the
 * classrooms' rows threw. Over MSW with the real classrooms and courses reads,
 * inside the tab's error boundary, the Classes list renders its classrooms.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import type { SetupServerApi } from 'msw/node'
import { ABACContext } from '@edforge/abac'
import { initI18n } from '@edforge/i18n'
import { resetViewport, setPhone } from '../../../../../../../test-utils/phone'

const SERVER_MODULE = '../../../../../../../test-utils/mocks/server'
const { server } = (await import(/* @vite-ignore */ SERVER_MODULE)) as { server: SetupServerApi }

const TOKEN = `e30.${btoa(JSON.stringify({ 'custom:tenantId': 'ten-1' }))}.sig`
vi.mock('@edforge/auth', () => ({ getIdToken: async () => TOKEN, isSigningOut: () => false, onUnauthorized: async () => undefined }))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => vi.fn(),
  useSearch: () => ({}),
  useRouter: () => ({ buildLocation: () => ({ publicHref: '/' }) }),
}))
vi.mock('@edforge/date-utils', async () => ({ ...(await vi.importActual<object>('@edforge/date-utils')), schoolToday: () => '2026-12-01' }))
vi.mock('@edforge/config/school-context-channel', () => ({
  getSchoolContext: () => ({ resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian' } }),
  onSchoolChange: () => () => undefined,
}))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'sch-1' }))
vi.mock('../../../../services/staff.service', () => ({ getOwnStaffId: async () => 'staff-me' }))
vi.mock('../../../../hooks/useSchool', () => ({ useAcademicYears: () => ({ isLoading: false, isError: false, data: [{ yearId: 'y83', isCurrent: true }] }) }))
vi.mock('../../../../hooks/useSchoolDays', () => ({ useSchoolDays: () => ({ days: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri'], hours: null, isLoading: false }) }))
vi.mock('../../../../hooks/useScheduleResources', () => ({ useSchoolClassPeriods: () => ({ data: { items: [] } }) }))
vi.mock('../../../../hooks/useAttendance', () => ({ useAttendanceOverview: () => ({ data: undefined }) }))

import { PhoneClassrooms } from '../PhoneClassrooms'
import { TabErrorBoundary } from '../../../common/TabErrorBoundary'

const SECTIONS = Array.from({ length: 3 }, (_, i) => ({
  sectionId: `sec-${i}`,
  sectionName: `Room ${i}`,
  sectionNumber: 'A',
  courseId: `course-${i}`,
  primaryTeacherId: `staff-${i}`,
  primaryTeacherName: `Teacher ${i}`,
  currentEnrollment: 5,
  maxEnrollment: 30,
  isActive: true,
}))
const COURSES = SECTIONS.map((s, i) => ({ courseId: s.courseId, courseName: `Course ${i}`, gradeLevels: [String(i + 1)] }))

const ADMIN = { id: 'user-2', globalRole: 'TenantAdmin' }
function show() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ABACContext.Provider value={{ user: ADMIN } as never}>
        <TabErrorBoundary tabName="Classrooms">
          <PhoneClassrooms />
        </TabErrorBoundary>
      </ABACContext.Provider>
    </QueryClientProvider>,
  )
}

describe('Classes survives a courses read without items', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  beforeEach(() => {
    setPhone()
    server.use(http.get('*/academics/sections', () => HttpResponse.json({ items: SECTIONS, hasMore: false })))
  })
  afterEach(() => {
    cleanup()
    server.resetHandlers()
    resetViewport()
  })

  it.each([
    ['answers {}', () => HttpResponse.json({})],
    ['answers null rows', () => HttpResponse.json({ items: [null, COURSES[0], null], hasMore: false })],
  ])('the courses read %s: the classrooms list, no error state', async (_, answer) => {
    server.use(http.get('*/academics/courses', answer))
    show()
    expect(await screen.findByText(/Class teacher Teacher 0/)).toBeInTheDocument()
    expect(screen.queryByText('Something went wrong')).not.toBeInTheDocument()
  })
})
