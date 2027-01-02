/**
 * Settings → Activity (/settings/audit): one unified, role-scoped Activity feed
 * merging people, academics, and finance audit newest first, grouped by day.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Outlet, RouterProvider, createMemoryHistory, createRootRoute, createRoute, createRouter } from '@tanstack/react-router'
import { initI18n } from '@edforge/i18n'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import type * as ApiClient from '@edforge/api-client'

vi.mock('@edforge/api-client', async (original) => ({ ...(await original<typeof ApiClient>()), apiGet: vi.fn() }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() } }))

const session = vi.hoisted(() => ({ user: null as Record<string, unknown> | null }))
vi.mock('../../../stores/auth.store', () => ({
  useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: session.user }),
}))
vi.mock('../../../lib/shell-context', () => ({
  useShell: () => ({
    activeSchoolId: 'school-hill',
    availableSchools: [
      { id: 'school-hill', name: 'Hillside School' },
      { id: 'school-lake', name: 'Lakeside School' },
    ],
  }),
}))

import { apiGet } from '@edforge/api-client'
import { validateAuditSearch } from '../../../lib/audit-trail'
import AuditTrailPage from '../audit'

const mock = (fn: unknown) => fn as ReturnType<typeof vi.fn>

const ADMIN = { id: 'user-admin', email: 'admin@example.edu', globalRole: 'TenantAdmin', assignments: {} }
const PRINCIPAL = { id: 'user-p', email: 'principal@example.edu', globalRole: 'TenantUser', assignments: { 'school-lake': 'Principal', 'school-hill': 'Teacher' } }
const TEACHER = { id: 'user-t', email: 'teacher@example.edu', globalRole: 'TenantUser', assignments: { 'school-hill': 'Teacher' } }
const ACCOUNTANT = { id: 'user-acc', email: 'acc@example.edu', globalRole: 'TenantUser', assignments: { 'school-hill': 'Accountant' } }

const ADMIN_ID = 'aaaaaaaa-0000-4000-8000-000000000001'
const AVERY_ID = 'bbbbbbbb-0000-4000-8000-000000000002'
const SITA_ID = 'cccccccc-0000-4000-8000-000000000003'
const NAMES: Record<string, string> = {
  [ADMIN_ID]: 'Asha Admin',
  [AVERY_ID]: 'Avery Example',
  [SITA_ID]: 'Sita Rai',
}

const roleAdded = {
  auditId: 'a1',
  occurredAt: '2026-11-24T06:00:00.000Z',
  action: 'ROLE_ADDED',
  actor: { userId: ADMIN_ID, kind: 'user' },
  target: { type: 'ROLE_ASSIGNMENT', id: `USER#${AVERY_ID}#ROLE#school-hill` },
  subject: { userId: AVERY_ID, schoolId: 'school-hill' },
  before: { role: 'Teacher', roles: ['Teacher'], isActive: true },
  after: { role: 'Principal', roles: ['Teacher', 'Principal'], isActive: true },
}

const signedIn = {
  auditId: 'a-signin',
  occurredAt: '2026-11-24T05:00:00.000Z',
  action: 'USER_SIGNED_IN',
  actor: { userId: SITA_ID, kind: 'user' },
  target: { type: 'USER', id: SITA_ID },
  subject: { userId: SITA_ID },
}

const disabled = {
  auditId: 'a2',
  occurredAt: '2026-11-20T06:00:00.000Z',
  action: 'USER_DISABLED',
  actor: { userId: ADMIN_ID, kind: 'user' },
  target: { type: 'USER', id: AVERY_ID },
  subject: { userId: AVERY_ID },
  before: { status: 'active' },
  after: { status: 'inactive' },
}

const attendanceTaken = {
  auditId: 'g1',
  schoolId: 'school-hill',
  changedAt: '2026-11-24T07:00:00.000Z',
  action: 'SECTION_ATTENDANCE_RECORDED',
  target: { type: 'StudentSectionAttendanceEvent', id: 'SEC_ATTEND#school-hill#sec-7b#2026-11-24' },
  changedBy: SITA_ID,
  changes: [],
}

const financeExport = {
  eventId: 'f1',
  eventType: 'finance.bulk_export.succeeded',
  occurredAt: '2026-11-24T06:30:00.000Z',
  operatorId: ADMIN_ID,
  schoolId: 'school-hill',
  documentCount: 12,
}

let routes: Record<string, (params?: Record<string, unknown>) => unknown>

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  session.user = ADMIN
  broadcastSchoolChange('school-hill', 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat', dateFormat: 'DD/MM/YYYY' })
  routes = {
    '/audit/people': (params) => (params?.cursor === 'cursor-2' ? { items: [disabled], hasMore: false } : { items: [roleAdded, signedIn], hasMore: true, lastEvaluatedKey: 'cursor-2' }),
    '/academics/audit': () => ({ items: [attendanceTaken], hasMore: false, partial: false }),
    '/finance/audit/bulk-export': () => ({ items: [financeExport], hasMore: false }),
  }
  mock(apiGet).mockImplementation(async (url: string, params?: Record<string, unknown>) => {
    const name = /^\/users\/(.+)\/display-name$/.exec(url)
    if (name) return { userId: name[1], displayName: NAMES[name[1]] ?? null }
    if (url === '/academics/sections/sec-7b') return { sectionId: 'sec-7b', sectionNumber: '7B', courseName: 'Science' }
    const route = routes[url]
    if (route) return route(params)
    throw new Error(`unexpected GET ${url}`)
  })
})

afterEach(() => {
  vi.useRealTimers()
  resetSchoolContext()
})

function renderAt(url: string) {
  const rootRoute = createRootRoute({ component: Outlet })
  const auditRoute = createRoute({ getParentRoute: () => rootRoute, path: '/settings/audit', component: AuditTrailPage, validateSearch: validateAuditSearch })
  const router = createRouter({ routeTree: rootRoute.addChildren([auditRoute]), history: createMemoryHistory({ initialEntries: [url] }) })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router as never} />
    </QueryClientProvider>,
  )
  return router
}

const auditCalls = (path: string) => mock(apiGet).mock.calls.filter(([url]) => url === path).map(([, params]) => params)

describe('Unified role-scoped Activity feed (#1157)', () => {
  it('adds the sign-in email only to accounts that share a name', async () => {
    const other = 'dddddddd-0000-4000-8000-000000000004'
    routes['/audit/people'] = () => ({ items: [{ ...disabled, subject: { userId: other }, target: { type: 'USER', id: other } }, roleAdded], hasMore: false })
    routes[`/users/${other}`] = () => ({ userId: other, email: 'asha+staff@example.edu' })
    routes[`/users/${ADMIN_ID}`] = () => ({ userId: ADMIN_ID, email: 'asha@example.edu' })
    NAMES[other] = 'Asha Admin'
    try {
      renderAt('/settings/audit')
      const feed = await screen.findByRole('grid', { name: 'Activity' })
      await waitFor(() => expect(within(feed).getAllByText(/Asha Admin \(asha\+staff@example\.edu\)/).length).toBeGreaterThan(0))
      expect(within(feed).getAllByText(/Asha Admin \(asha@example\.edu\)/).length).toBeGreaterThan(0)
      expect(within(feed).queryByText(/Avery Example \(/)).toBeNull()
      expect(mock(apiGet).mock.calls.some(([url]) => url === `/users/${AVERY_ID}`)).toBe(false)
    } finally {
      delete NAMES[other]
    }
  })

  it('merges people, academics, and finance audit newest first and hides field diffs behind Details', async () => {
    renderAt('/settings/audit')
    const feed = await screen.findByRole('grid', { name: 'Activity' })

    expect(await within(feed).findByText('Sita Rai took attendance for 7B Science')).toBeInTheDocument()
    expect(await within(feed).findByText('Asha Admin exported 12 finance documents')).toBeInTheDocument()
    expect(await within(feed).findByText("Asha Admin changed Avery Example's role to Principal")).toBeInTheDocument()
    expect(await within(feed).findByText('Sita Rai signed in')).toBeInTheDocument()

    // Field diff is hidden until Details is clicked
    expect(within(feed).queryByRole('list', { name: 'Changes' })).not.toBeInTheDocument()
    fireEvent.click(within(feed).getByRole('button', { name: 'Details' }))
    expect(within(feed).getByRole('list', { name: 'Changes' })).toHaveTextContent('Roles: Teacher → changed to Teacher, Principal')
  })

  it('reads older entries across sources as the list nears its end', async () => {
    let seen: IntersectionObserverCallback | undefined
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(cb: IntersectionObserverCallback) {
          seen = cb
        }
        observe() {}
        disconnect() {}
        unobserve() {}
        takeRecords() {
          return []
        }
      },
    )
    renderAt('/settings/audit')
    const feed = await screen.findByRole('grid', { name: 'Activity' })
    await within(feed).findByText("Asha Admin changed Avery Example's role to Principal")

    await act(async () => seen?.([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver))
    expect(await within(feed).findByText('Account disabled')).toBeInTheDocument()
    expect(auditCalls('/audit/people')).toEqual([{ limit: 25 }, { limit: 25, cursor: 'cursor-2' }])
    vi.unstubAllGlobals()
  })

  it('scopes a principal to their own school without scope=mine', async () => {
    session.user = PRINCIPAL
    renderAt('/settings/audit')
    await screen.findByRole('grid', { name: 'Activity' })

    await waitFor(() => expect(auditCalls('/audit/people')).toEqual([{ schoolId: 'school-lake', limit: 25 }]))
    expect(auditCalls('/academics/audit')).toEqual([{ schoolId: 'school-lake', limit: 25 }])
  })

  it('lets a teacher open Activity with scope=mine and toggle My classes (no access wall)', async () => {
    session.user = TEACHER
    renderAt('/settings/audit')

    expect(screen.queryByText("You can't open Activity")).not.toBeInTheDocument()
    const feed = await screen.findByRole('grid', { name: 'My activity' })
    expect(await within(feed).findByText('Sita Rai took attendance for 7B Science')).toBeInTheDocument()

    expect(auditCalls('/audit/people')).toEqual([{ schoolId: 'school-hill', scope: 'mine', limit: 25 }])
    expect(auditCalls('/academics/audit')).toEqual([{ schoolId: 'school-hill', scope: 'mine', limit: 25 }])
    expect(auditCalls('/finance/audit/bulk-export')).toEqual([])

    const myClassesBtn = screen.getByRole('button', { name: 'My classes' })
    fireEvent.click(myClassesBtn)
    expect(await screen.findByRole('grid', { name: 'My classes' })).toBeInTheDocument()
  })

  it('reads only the last 7 school days when asked', async () => {
    renderAt('/settings/audit?when=week')
    await screen.findByRole('grid', { name: 'Activity' })
    await waitFor(() => expect(auditCalls('/audit/people')[0]).toMatchObject({ from: expect.stringMatching(/^2026|^20\d\d-/) }))
  })

  it('lets an accountant open Activity with scope=mine and Finance area', async () => {
    session.user = ACCOUNTANT
    renderAt('/settings/audit?area=finance')

    const feed = await screen.findByRole('grid', { name: 'My activity' })
    expect(await within(feed).findByText('Asha Admin exported 12 finance documents')).toBeInTheDocument()
    expect(auditCalls('/finance/audit/bulk-export')).toEqual([{ schoolId: 'school-hill', limit: 25 }])
  })

  it('shows plain empty state when a teacher has no activity yet', async () => {
    session.user = TEACHER
    routes['/audit/people'] = () => ({ items: [], hasMore: false })
    routes['/academics/audit'] = () => ({ items: [], hasMore: false, partial: false })
    renderAt('/settings/audit')

    expect(await screen.findByText('No activity recorded for you yet.')).toBeInTheDocument()
  })
})
