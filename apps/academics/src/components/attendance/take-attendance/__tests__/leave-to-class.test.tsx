/// <reference types="@testing-library/jest-dom" />
/**
 * Closing Take attendance on a phone leaves nothing behind the classroom: its Back opens the page
 * before it, never Take attendance again. The real classroom and attendance pages, on the browser's
 * own history.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { initI18n } from '@edforge/i18n'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createRootRoute, createRoute, createRouter, Navigate, Outlet, RouterProvider, type AnyRouter } from '@tanstack/react-router'
import { getPhoneChrome } from '@edforge/config/phone-chrome'
import { schoolToday } from '@edforge/date-utils'
import { sectionAttendanceKeys } from '../../../../hooks/useSectionAttendance'
import { sectionKeys } from '../../../../hooks/useSections'
import { ClassroomDetailPage } from '../../../../routes/classrooms/$sectionId'
import { TakeAttendancePage } from '../TakeAttendancePage'
import { resetViewport, setPhone } from '../../../../../../../test-utils/phone'

const SCHOOL = '11111111-1111-1111-1111-111111111111'
const SECTION = '22222222-2222-2222-2222-222222222222'
const CLASS = `/classrooms/${SECTION}`

vi.mock('@edforge/abac', async (orig) => ({
  ...(await orig<object>()),
  usePermission: () => true,
  useAcadFlag: (flag: string) => flag === 'acadTakeAttendancePage',
  useResourcePermissions: () => ({ view: true, create: false, edit: false, delete: false }),
}))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => SCHOOL }))
vi.mock('../../../../services/health-alert.service', () => ({ listHealthAlerts: () => Promise.resolve([]) }))
// Nothing answers: what the test does not seed stays pending.
vi.mock('../../../../lib/api', () => ({ api: {}, apiGet: () => new Promise(() => {}), apiPost: vi.fn(), apiPatch: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn() }))
// The classroom's attendance step, where the Take attendance page is on: it sends you there.
vi.mock('../../../../components/classrooms/progress/ProgressTab', () => ({
  ProgressTab: () => <Navigate to={'/classrooms/$sectionId/attendance' as never} params={{ sectionId: SECTION } as never} replace />,
}))

const section = {
  sectionId: SECTION, schoolId: SCHOOL, courseId: 'c-sci', courseName: 'Science', academicYearId: 'y-1', sectionNumber: 'B', sectionName: 'Grade 8 B',
  maxEnrollment: 40, currentEnrollment: 2, isActive: true, status: 'open', meetings: [], staff: [],
}

let router: AnyRouter

async function open(address: string) {
  window.history.replaceState(null, '', address)
  const root = createRootRoute({ component: () => <Outlet /> })
  const page = (path: string, component: () => React.ReactNode) => createRoute({ getParentRoute: () => root, path, component })
  router = createRouter({
    routeTree: root.addChildren([
      page('/today', () => <h1>Today</h1>),
      page('/classrooms', () => <h1>Classes</h1>),
      page('/classrooms/$sectionId', () => <ClassroomDetailPage />),
      page('/classrooms/$sectionId/attendance', () => <TakeAttendancePage />),
    ]),
  }) as unknown as AnyRouter
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(sectionKeys.detail(SECTION), section)
  client.setQueryData(sectionAttendanceKeys.records(SECTION, SCHOOL, schoolToday()), [])
  await act(async () => {
    render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    )
  })
}

const go = (to: string) => act(async () => void (await router.navigate({ to: to as never })))
const at = (path: string) => waitFor(() => expect(window.location.pathname).toBe(path))
/** What the classroom's Back does where the page draws none of its own (Dock `useGoBack`), and the phone's gesture. */
const back = () => act(async () => window.history.back())
const close = async () => userEvent.click((await screen.findAllByRole('button', { name: 'Cancel' }))[0])

describe('closing Take attendance on a phone', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  beforeEach(() => setPhone())
  afterEach(() => {
    cleanup()
    router.history.destroy()
    resetViewport()
  })

  it('goes back to the classroom it was opened from, and Back there opens the page before the classroom', async () => {
    await open('/today')
    await go(CLASS)
    await waitFor(() => expect(getPhoneChrome()?.primaryAction?.label).toBe('Take attendance'))
    await act(async () => getPhoneChrome()!.primaryAction!.onPress!())
    await at(`${CLASS}/attendance`)
    await close()
    await at(CLASS)
    await back()
    await at('/today')
  })

  it('opened from another page, the classroom takes its place', async () => {
    await open('/classrooms')
    await go(`${CLASS}/attendance`)
    await close()
    await at(CLASS)
    await back()
    await at('/classrooms')
  })

  it('a classroom further back is not the page before it', async () => {
    await open('/classrooms')
    await go(CLASS)
    await go('/today')
    await go(`${CLASS}/attendance`)
    await close()
    await at(CLASS)
    await back()
    await at('/today')
  })
})
