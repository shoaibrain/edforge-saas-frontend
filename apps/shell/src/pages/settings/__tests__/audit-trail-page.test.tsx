/**
 * Settings → Activity (/settings/audit), mocked at the apiGet boundary with
 * the real wire envelope: the People and access | Academics switch, entries
 * under school-day headings, readable lines (no raw JSON or server role
 * names), Show older with the cursor, the filters sent to the server, who may
 * read which trail, and every documented refusal in plain words.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Outlet, RouterProvider, createMemoryHistory, createRootRoute, createRoute, createRouter } from '@tanstack/react-router'
import { i18n, initI18n } from '@edforge/i18n'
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

const NAMES: Record<string, string> = { 'aaaaaaaa-0000-4000-8000-000000000001': 'Asha Admin', 'bbbbbbbb-0000-4000-8000-000000000002': 'Avery Example' }
const ADMIN_ID = 'aaaaaaaa-0000-4000-8000-000000000001'
const AVERY_ID = 'bbbbbbbb-0000-4000-8000-000000000002'

const roleAdded = {
  auditId: 'a1',
  occurredAt: '2026-11-24T06:00:00.000Z',
  action: 'ROLE_ADDED',
  actor: { userId: ADMIN_ID, kind: 'user' },
  target: { type: 'ROLE_ASSIGNMENT', id: `USER#${AVERY_ID}#ROLE#school-hill` },
  subject: { userId: AVERY_ID, schoolId: 'school-hill' },
  before: { role: 'Teacher', roles: ['Teacher'], isActive: true },
  after: { role: 'Teacher', roles: ['Teacher', 'Principal'], isActive: true },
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
const gradeRecorded = {
  auditId: 'g1',
  schoolId: 'school-hill',
  changedAt: '2026-11-24T06:00:00.000Z',
  action: 'GRADE_RECORDED',
  target: { type: 'Grade', id: 'grade-key' },
  changedBy: ADMIN_ID,
  changes: [{ field: 'letterGradeEarned', oldValue: 'B', newValue: 'A' }],
  reason: 'Rechecked paper',
}

const staffScheduled = {
  auditId: 's1',
  occurredAt: '2026-11-22T06:00:00.000Z',
  action: 'STAFF_EMPLOYMENT_SCHEDULED',
  actor: { userId: ADMIN_ID, kind: 'user' },
  target: { type: 'STAFF', id: 'staff-no-login' },
  subject: { staffId: 'staff-no-login' },
  before: { employmentStatus: 'active' },
  after: { employmentStatus: 'on_leave', effectiveDate: '2026-12-01' },
}
const sectionDropped = (auditId: string) => ({
  auditId,
  schoolId: 'school-hill',
  changedAt: '2026-11-23T06:00:00.000Z',
  action: 'SECTION_STUDENT_DROPPED',
  target: { type: 'StudentSectionAssociation', id: 'SEC_ENROLL#school-hill#sec-7b#stu-avery' },
  changedBy: ADMIN_ID,
  changes: [],
})
const courseArchived = {
  auditId: 'c1',
  schoolId: 'school-hill',
  changedAt: '2026-11-22T06:00:00.000Z',
  action: 'COURSE_ARCHIVED',
  target: { type: 'COURSE', id: 'course-math' },
  changedBy: ADMIN_ID,
  changes: [],
}

function refused(status: number, code: string | undefined, path: string) {
  return Object.assign(new Error(`Request failed with status code ${status}`), {
    response: {
      status,
      data: { statusCode: status, errorCode: status === 403 ? 'FORBIDDEN' : 'BAD_REQUEST', ...(code && { code }), message: 'refused', timestamp: '2026-11-24T06:00:00.000Z', requestId: 'req-test', path },
    },
  })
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
    '/audit/people': (params) => (params?.cursor === 'cursor-2' ? { items: [disabled], hasMore: false } : { items: [roleAdded], hasMore: true, lastEvaluatedKey: 'cursor-2' }),
    '/academics/audit': () => ({ items: [gradeRecorded], hasMore: false, partial: false }),
  }
  mock(apiGet).mockImplementation(async (url: string, params?: Record<string, unknown>) => {
    const name = /^\/users\/(.+)\/display-name$/.exec(url)
    if (name) return { userId: name[1], displayName: NAMES[name[1]] ?? null }
    if (url === '/staff/staff-no-login') return { staffId: 'staff-no-login', firstName: 'Rowan', lastSurname: 'Example' }
    if (url === '/academics/students/stu-avery') return { studentId: 'stu-avery', fullName: 'Avery Student' }
    if (url === '/academics/sections/sec-7b') return { sectionId: 'sec-7b', sectionNumber: '7B', courseName: 'Science' }
    if (url === '/academics/courses/course-math') throw refused(404, undefined, url)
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

describe('Activity — people and access', () => {
  it('reads every school for an organization admin and shows each change as readable lines', async () => {
    renderAt('/settings/audit')
    const feed = await screen.findByRole('region', { name: 'People and access' })
    expect(await within(feed).findByText('Principal role added at Hillside School')).toBeInTheDocument()
    expect(await within(feed).findByText('For Avery Example · by Asha Admin')).toBeInTheDocument()
    const changes = within(feed).getByRole('list', { name: 'Changes' })
    expect(changes).toHaveTextContent('Roles: Teacher → changed to Teacher, Principal')
    expect(feed.textContent).not.toMatch(/[{}]|"role"/)
    expect(auditCalls('/audit/people')).toEqual([{ limit: 25 }])
  })

  it('loads older entries with the cursor on Show older', async () => {
    renderAt('/settings/audit')
    const feed = await screen.findByRole('region', { name: 'People and access' })
    await within(feed).findByText('Principal role added at Hillside School')
    fireEvent.click(within(feed).getByRole('button', { name: 'Show older' }))
    expect(await within(feed).findByText('Account disabled')).toBeInTheDocument()
    expect(feed).toHaveTextContent('Status: Active → changed to Inactive')
    expect(auditCalls('/audit/people')).toEqual([{ limit: 25 }, { limit: 25, cursor: 'cursor-2' }])
    expect(within(feed).queryByRole('button', { name: 'Show older' })).not.toBeInTheDocument()
  })

  it('sends the person, school and school-day range to the server', async () => {
    renderAt(`/settings/audit?school=school-hill&person=user:${AVERY_ID}&from=2026-11-01&to=2026-11-24`)
    await screen.findByRole('region', { name: 'People and access' })
    await waitFor(() =>
      expect(auditCalls('/audit/people')).toEqual([
        { schoolId: 'school-hill', userId: AVERY_ID, from: '2026-10-31T18:15:00.000Z', to: '2026-11-24T18:14:59.999Z', limit: 25 },
      ]),
    )
    expect(screen.getByText('Only changes tied to this school show here. Changes to an account itself are not tied to a school.')).toBeInTheDocument()
  })

  it('names a school for a principal, from their own schools only', async () => {
    session.user = PRINCIPAL
    renderAt('/settings/audit')
    await screen.findByRole('region', { name: 'People and access' })
    expect(auditCalls('/audit/people')).toEqual([{ schoolId: 'school-lake', limit: 25 }])
    fireEvent.click(screen.getByRole('button', { name: /School/ }))
    const options = await screen.findAllByRole('option')
    expect(options.map((o) => o.textContent)).toEqual(['Lakeside School'])
  })

  it('says PEOPLE_AUDIT_FORBIDDEN in plain words', async () => {
    routes['/audit/people'] = () => {
      throw refused(403, 'PEOPLE_AUDIT_FORBIDDEN', '/audit/people')
    }
    renderAt('/settings/audit')
    expect(await screen.findByText('Only an organization admin, or a principal for their own schools, can see changes to people and access.')).toBeInTheDocument()
  })

  it('offers to start again when the server refuses the cursor', async () => {
    let first = true
    routes['/audit/people'] = (params) => {
      if (params?.cursor) throw refused(400, 'INVALID_CURSOR', '/audit/people')
      const page = first ? { items: [roleAdded], hasMore: true, lastEvaluatedKey: 'cursor-2' } : { items: [roleAdded], hasMore: false }
      first = false
      return page
    }
    renderAt('/settings/audit')
    const feed = await screen.findByRole('region', { name: 'People and access' })
    await within(feed).findByText('Principal role added at Hillside School')
    fireEvent.click(within(feed).getByRole('button', { name: 'Show older' }))
    expect(await within(feed).findByText('The list changed while you were paging.')).toBeInTheDocument()
    expect(within(feed).queryByRole('button', { name: 'Show older' })).not.toBeInTheDocument()
    fireEvent.click(within(feed).getByRole('button', { name: 'Start again from the newest' }))
    await waitFor(() => expect(auditCalls('/audit/people')).toEqual([{ limit: 25 }, { limit: 25, cursor: 'cursor-2' }, { limit: 25 }]))
    await waitFor(() => expect(within(feed).queryByText('The list changed while you were paging.')).not.toBeInTheDocument())
  })

  it('follows a few empty filtered pages on, then leaves the rest to Show older', async () => {
    routes['/audit/people'] = (params) => ({ items: [], hasMore: true, lastEvaluatedKey: `after-${String(params?.cursor ?? 'start')}` })
    renderAt(`/settings/audit?person=user:${AVERY_ID}`)
    const feed = await screen.findByRole('region', { name: 'People and access' })
    expect(await within(feed).findByText('No matching changes among the latest entries. Show older to keep looking.')).toBeInTheDocument()
    expect(auditCalls('/audit/people')).toHaveLength(4)
    fireEvent.click(within(feed).getByRole('button', { name: 'Show older' }))
    await waitFor(() => expect(auditCalls('/audit/people')).toHaveLength(8))
  })

  it('does not read a range that ends before it starts', async () => {
    renderAt('/settings/audit?from=2026-11-24&to=2026-11-01')
    expect(await screen.findByText('The start date is after the end date. Pick a start on or before the end.')).toBeInTheDocument()
    expect(auditCalls('/audit/people')).toEqual([])
  })

  it('ignores URL values outside the allowed sets instead of breaking the page', async () => {
    const router = renderAt('/settings/audit?from=garbage&to=2026-11-24&person=bogus&school=school-gone')
    const feed = await screen.findByRole('region', { name: 'People and access' })
    await within(feed).findByText('Principal role added at Hillside School')
    expect(auditCalls('/audit/people')).toEqual([{ to: '2026-11-24T18:14:59.999Z', limit: 25 }])
    expect(screen.getByRole('button', { name: 'School: All schools' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Person: Everyone' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/settings/audit')
  })

  it('asks to check the filters when the server refuses them, and Clear filters drops them', async () => {
    routes['/audit/people'] = (params) => {
      if (params?.userId) {
        throw Object.assign(new Error('Request failed with status code 400'), {
          response: {
            status: 400,
            data: { statusCode: 400, errorCode: 'BAD_REQUEST', message: 'Validation failed', errors: [{ path: ['userId'], message: 'Invalid', code: 'invalid_string' }], timestamp: '2026-11-24T06:00:00.000Z', requestId: 'req-test', path: '/audit/people' },
          },
        })
      }
      return { items: [roleAdded], hasMore: false }
    }
    const router = renderAt(`/settings/audit?person=user:${AVERY_ID}`)
    expect(await screen.findByText("Check the filters — one of them isn't valid.")).toBeInTheDocument()
    expect(screen.queryByText("We couldn't load activity.")).not.toBeInTheDocument()
    fireEvent.click(screen.getAllByRole('button', { name: 'Clear filters' }).at(-1) as HTMLElement)
    await waitFor(() => expect(router.state.location.search).toEqual({}))
    const feed = await screen.findByRole('region', { name: 'People and access' })
    expect(await within(feed).findByText('Principal role added at Hillside School')).toBeInTheDocument()
  })

  it('writes the day heading and each time in Nepali when the language is Nepali', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-24T12:00:00.000Z'))
    routes['/audit/people'] = () => ({ items: [roleAdded, disabled], hasMore: false })
    await i18n.changeLanguage('ne')
    try {
      renderAt('/settings/audit')
      const feed = await screen.findByRole('region', { name: 'व्यक्ति र पहुँच' })
      expect(await within(feed).findByRole('heading', { name: 'आज · ८ मंसिर २०८३' })).toBeInTheDocument()
      expect(within(feed).getByRole('heading', { name: '४ मंसिर' })).toBeInTheDocument()
      const times = within(feed).getAllByText((text) => text.startsWith('११:४५'))
      expect(times).toHaveLength(2)
      for (const time of times) expect(time.textContent).not.toMatch(/[0-9]/)
    } finally {
      await i18n.changeLanguage('en')
    }
  })

  it('names a staff member who has no login from their staff record', async () => {
    routes['/audit/people'] = () => ({ items: [staffScheduled], hasMore: false })
    renderAt('/settings/audit')
    const feed = await screen.findByRole('region', { name: 'People and access' })
    expect(await within(feed).findByText('For Rowan Example · by Asha Admin')).toBeInTheDocument()
    expect(auditCalls('/staff/staff-no-login')).toHaveLength(1)
  })

  it('stays closed to someone who is neither an organization admin nor a principal', async () => {
    session.user = TEACHER
    renderAt('/settings/audit')
    expect(await screen.findByText("You can't open Activity")).toBeInTheDocument()
    expect(apiGet).not.toHaveBeenCalled()
  })
})

describe('Activity — academics', () => {
  it("reads the active school's academic audit as readable lines", async () => {
    renderAt('/settings/audit?tab=academics')
    const feed = await screen.findByRole('region', { name: 'Academics' })
    expect(await within(feed).findByText('Grade recorded')).toBeInTheDocument()
    expect(await within(feed).findByText('Grade · by Asha Admin')).toBeInTheDocument()
    expect(within(feed).getByText('Reason: Rechecked paper')).toBeInTheDocument()
    expect(within(feed).getByRole('list', { name: 'Changes' })).toHaveTextContent('Letter grade: B → changed to A')
    expect(auditCalls('/academics/audit')).toEqual([{ schoolId: 'school-hill', limit: 25 }])
  })

  it('names the student and classroom an entry is about, reading each record once', async () => {
    routes['/academics/audit'] = () => ({ items: [sectionDropped('d1'), sectionDropped('d2')], hasMore: false, partial: false })
    renderAt('/settings/audit?tab=academics')
    const feed = await screen.findByRole('region', { name: 'Academics' })
    const lines = await within(feed).findAllByText('Classroom enrollment: Avery Student in 7B Science · by Asha Admin')
    expect(lines).toHaveLength(2)
    expect(auditCalls('/academics/students/stu-avery')).toEqual([{ schoolId: 'school-hill' }])
    expect(auditCalls('/academics/sections/sec-7b')).toEqual([{ schoolId: 'school-hill' }])
  })

  it('keeps the generic label when a record cannot be read', async () => {
    routes['/academics/audit'] = () => ({ items: [courseArchived], hasMore: false, partial: false })
    renderAt('/settings/audit?tab=academics')
    const feed = await screen.findByRole('region', { name: 'Academics' })
    await waitFor(() => expect(auditCalls('/academics/courses/course-math')).toHaveLength(1))
    expect(await within(feed).findByText('Course · by Asha Admin')).toBeInTheDocument()
  })

  it('keeps paging a partial page from its cursor', async () => {
    routes['/academics/audit'] = (params) =>
      params?.cursor ? { items: [{ ...gradeRecorded, auditId: 'g2', action: 'GRADE_FINALIZED', changes: [] }], hasMore: false, partial: false } : { items: [gradeRecorded], hasMore: false, partial: true, lastEvaluatedKey: 'cursor-p' }
    renderAt('/settings/audit?tab=academics')
    const feed = await screen.findByRole('region', { name: 'Academics' })
    await within(feed).findByText('Grade recorded')
    fireEvent.click(within(feed).getByRole('button', { name: 'Show older' }))
    expect(await within(feed).findByText('Grade finalized')).toBeInTheDocument()
    expect(auditCalls('/academics/audit')).toEqual([{ schoolId: 'school-hill', limit: 25 }, { schoolId: 'school-hill', limit: 25, cursor: 'cursor-p' }])
  })

  it.each([
    [403, 'ACADEMIC_AUDIT_SCHOOL_ONLY', "Only school leaders can read this school's academic audit."],
    [403, undefined, "Only school leaders can read this school's academic audit."],
    [400, 'AUDIT_QUERY_INVALID', 'The start date is after the end date. Pick a start on or before the end.'],
  ])('says a %i %s refusal in plain words', async (status, code, copy) => {
    routes['/academics/audit'] = () => {
      throw refused(status, code, '/academics/audit')
    }
    renderAt('/settings/audit?tab=academics')
    expect(await screen.findByText(copy)).toBeInTheDocument()
  })

  it('tries a dropped connection once more, then offers a retry', async () => {
    let calls = 0
    routes['/academics/audit'] = () => {
      calls++
      if (calls <= 2) throw new Error('Network Error')
      return { items: [gradeRecorded], hasMore: false, partial: false }
    }
    renderAt('/settings/audit?tab=academics')
    expect(await screen.findByText("We couldn't load activity.", undefined, { timeout: 4000 })).toBeInTheDocument()
    expect(calls).toBe(2)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Grade recorded')).toBeInTheDocument()
  })
})

describe('Activity — layout and values', () => {
  const roleToStandard = {
    auditId: 'r1',
    occurredAt: '2026-11-23T10:30:00.000Z',
    action: 'USER_GLOBAL_ROLE_CHANGED',
    actor: { userId: ADMIN_ID, kind: 'user' },
    target: { type: 'USER', id: AVERY_ID },
    subject: { userId: AVERY_ID },
    before: { globalRole: 'TenantAdmin', status: 'ACTIVE' },
    after: { globalRole: 'TenantUser', status: 'INACTIVE' },
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-24T12:00:00.000Z'))
  })

  it('is called Activity, and switches between People and access and Academics in the URL', async () => {
    const router = renderAt('/settings/audit')
    expect(await screen.findByRole('heading', { level: 1, name: 'Activity' })).toBeInTheDocument()
    expect(screen.getByText("Who changed what, and when: people's access, and each school's academic records.")).toBeInTheDocument()
    const area = screen.getByRole('group', { name: 'Area' })
    expect(within(area).getByRole('button', { name: 'People and access' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
    fireEvent.click(within(area).getByRole('button', { name: 'Academics' }))
    await waitFor(() => expect(router.state.location.search).toEqual({ tab: 'academics' }))
    expect(await screen.findByRole('region', { name: 'Academics' })).toBeInTheDocument()
    expect(within(area).getByRole('button', { name: 'Academics' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('groups entries under school-day headings, newest first, each with its time in the school zone', async () => {
    routes['/audit/people'] = () => ({ items: [roleAdded, roleToStandard, disabled], hasMore: false })
    renderAt('/settings/audit')
    const feed = await screen.findByRole('region', { name: 'People and access' })
    await within(feed).findByText('Principal role added at Hillside School')
    expect(within(feed).getAllByRole('heading').map((h) => h.textContent)).toEqual(['Today · 8 Mangsir 2083', 'Yesterday · 7 Mangsir', '4 Mangsir'])
    const today = within(feed).getByRole('list', { name: 'Today · 8 Mangsir 2083' })
    expect(within(today).getByText('11:45 AM')).toBeInTheDocument()
    expect(within(within(feed).getByRole('list', { name: '4 Mangsir' })).getByText('Account disabled')).toBeInTheDocument()
    expect(feed).toHaveTextContent('3 changes shown')
  })

  it('keeps a day together across Show older pages', async () => {
    const sameDay = { ...disabled, auditId: 'a3', occurredAt: '2026-11-24T04:00:00.000Z' }
    routes['/audit/people'] = (params) => (params?.cursor ? { items: [sameDay], hasMore: false } : { items: [roleAdded], hasMore: true, lastEvaluatedKey: 'cursor-2' })
    renderAt('/settings/audit')
    const feed = await screen.findByRole('region', { name: 'People and access' })
    await within(feed).findByText('Principal role added at Hillside School')
    fireEvent.click(within(feed).getByRole('button', { name: 'Show older' }))
    await within(feed).findByText('Account disabled')
    expect(within(feed).getAllByRole('heading')).toHaveLength(1)
    expect(within(feed).getByRole('list', { name: 'Today · 8 Mangsir 2083' }).querySelectorAll(':scope > li')).toHaveLength(2)
  })

  it("reads the server's role and capitalised values as words", async () => {
    routes['/audit/people'] = () => ({ items: [roleToStandard], hasMore: false })
    renderAt('/settings/audit')
    const feed = await screen.findByRole('region', { name: 'People and access' })
    const changes = await within(feed).findByRole('list', { name: 'Changes' })
    expect(changes).toHaveTextContent('Global role: Organization admin → changed to Standard user')
    expect(changes).toHaveTextContent('Status: Active → changed to Inactive')
    expect(feed.textContent).not.toMatch(/TenantUser|TenantAdmin|INACTIVE/)
  })
})
