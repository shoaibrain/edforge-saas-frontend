/**
 * The People overview (P5): the sentence lead says only what the data holds
 * (attendance on or off, a closed day, no cover line), the staff room seats
 * faces by department, and the rights gates: leaders see who is away and the
 * attendance marks, Waiting on you is the viewer's own, Add staff is for those
 * who may add staff, and the page holds one filled button.
 */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { initI18n } from '@edforge/i18n'
import { getPageActions } from '@edforge/config/phone-chrome'

const SCHOOL = 'school-hill'
// A Friday.
const TODAY = '2026-11-27'
const api = vi.hoisted(() => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPatch: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn() }))
const route = vi.hoisted(() => ({ navigate: vi.fn() }))
vi.mock('../../lib/api', () => api)
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => route.navigate,
  useSearch: () => ({}),
  useRouter: () => ({ buildLocation: (o: { to: string; search?: Record<string, string> }) => ({ publicHref: `/people${o.to}${o.search && Object.keys(o.search).length ? `?${new URLSearchParams(o.search)}` : ''}` }) }),
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}))
vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => SCHOOL }))

type Persona = 'admin' | 'principal' | 'vp' | 'teacher'
const viewer = vi.hoisted(() => ({ persona: 'admin' as 'admin' | 'principal' | 'vp' | 'teacher' }))
vi.mock('@edforge/abac', async () => {
  const { createContext } = await import('react')
  return {
    ABACContext: createContext(null),
    useIsTenantAdmin: () => viewer.persona === 'admin',
    useIsSchoolLead: () => viewer.persona !== 'teacher',
    // create/edit/manage:staff: a TenantAdmin and the Principal; everyone else views.
    usePermission: (action: string) => action === 'view' || viewer.persona === 'admin' || viewer.persona === 'principal',
  }
})
vi.mock('@edforge/forms', () => ({ useTenantContext: () => ({ archetype: 'PABSON' }) }))
vi.mock('@edforge/date-utils', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useSchoolToday: () => TODAY,
  useSchoolDate: () => ({ today: TODAY, calendar: 'gregorian', format: (v: string) => v, formatRange: (a: string, b: string) => `${a}–${b}`, parts: () => null, rangeParts: () => null }),
}))
const screenSize = vi.hoisted(() => ({ phone: false }))
vi.mock('@edforge/ui', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useIsPhone: () => screenSize.phone }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

import { Overview } from '../overview'

const person = (id: string, over: Record<string, unknown> = {}) => ({
  staffId: id, staffUniqueId: id, firstName: id, lastSurname: 'Rai', email: `${id}@x.np`, phone: '9851000000', birthDate: '1990-01-01',
  role: 'teacher', employmentType: 'full_time', employmentStatus: 'active', accessStatus: 'active', primarySchoolId: SCHOOL, hireDate: '2020-01-01', ...over,
})
const leave = (id: string, staffId: string, over: Record<string, unknown> = {}) => ({
  leaveId: id, staffId, staffName: `${staffId} Rai`, leaveType: 'sick', startDate: TODAY, endDate: TODAY, durationType: 'full_day', totalDays: 1, status: 'approved', ...over,
})

const config = vi.hoisted(() => ({ staffAttendance: false, schoolDays: [0, 1, 2, 3, 4, 5], day: null as null | Array<{ staffId: string; status: string }> }))

function renderAs(persona: Persona) {
  viewer.persona = persona
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <Overview />
    </QueryClientProvider>,
  )
}

const lead = () => screen.findByRole('heading', { level: 2, name: /\.$/ })
const room = () => screen.getByRole('region', { name: 'Staff room today' })

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  screenSize.phone = false
  Object.assign(config, { staffAttendance: false, schoolDays: [0, 1, 2, 3, 4, 5], day: null })
  api.apiGet.mockImplementation(async (url: string) => {
    if (url === '/staff')
      return {
        items: [
          person('anita', { departmentName: 'Science' }),
          person('prakash', { departmentName: 'Science', accessStatus: 'none' }),
          person('bina', { departmentName: 'Office' }),
          person('chet'),
          person('bibhuti', { employmentStatus: 'terminated' }),
        ],
        hasMore: false,
      }
    if (url === `/schools/${SCHOOL}/leave`) return { items: [leave('a', 'anita'), leave('w', 'dipa', { status: 'pending', leaveType: 'personal', startDate: '2026-12-09', endDate: '2026-12-10', createdAt: '2026-11-25T08:00:00Z' })], truncated: false }
    if (url === `/schools/${SCHOOL}/configuration`) return { schoolId: SCHOOL, schoolDays: config.schoolDays, features: { staffAttendance: config.staffAttendance } }
    if (url === `/schools/${SCHOOL}/staff-attendance`)
      return { enabled: config.staffAttendance, days: config.day ? [{ schoolId: SCHOOL, date: TODAY, entries: config.day, markedBy: 'u', markedAt: `${TODAY}T04:00:00Z`, version: 1 }] : [] }
    return { items: [] }
  })
})

describe('the sentence lead', () => {
  it('with staff attendance off, counts who is working from leave alone and never says classes are covered', async () => {
    renderAs('admin')
    expect(await lead()).toHaveTextContent('3 of 4 are working today. One is away.')
    expect(screen.queryByText(/covered|cover/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/\bRoll\b/)).not.toBeInTheDocument()
  })

  it('with staff attendance on and today saved, counts who is in and who is away (on leave or not in)', async () => {
    Object.assign(config, { staffAttendance: true, day: [{ staffId: 'anita', status: 'on_leave' }, { staffId: 'prakash', status: 'present' }, { staffId: 'bina', status: 'absent' }] })
    renderAs('admin')
    expect(await lead()).toHaveTextContent('1 of 4 are in. Two are away.')
    expect(within(room()).getByText('1 not marked yet')).toBeInTheDocument()
    expect(within(room()).getByText('chet Rai, not marked yet')).toBeInTheDocument()
    expect(within(room()).getByText('bina Rai, away')).toBeInTheDocument()
  })

  it('with staff attendance on but not taken yet, claims nobody in and asks for it', async () => {
    config.staffAttendance = true
    renderAs('vp')
    expect(await lead()).toHaveTextContent('3 of 4 are working today. One is away.')
    const waiting = screen.getByRole('region', { name: 'Waiting on you' })
    expect(within(waiting).getByText("Staff attendance isn't taken yet")).toBeInTheDocument()
    expect(within(waiting).getByRole('button', { name: 'Take staff attendance' })).toBeInTheDocument()
    expect(within(room()).queryByText(/not marked yet/)).not.toBeInTheDocument()
  })

  it('on a closed day says the school is closed and asks for no attendance', async () => {
    Object.assign(config, { staffAttendance: true, schoolDays: [0, 1, 2, 3, 4] })
    renderAs('vp')
    expect(await lead()).toHaveTextContent('The school is closed today.')
    expect(screen.queryByText("Staff attendance isn't taken yet")).not.toBeInTheDocument()
  })

  it('for a colleague who is not a lead, says how many work here and nothing about leave', async () => {
    renderAs('teacher')
    expect(await lead()).toHaveTextContent('4 people work here.')
  })
})

describe('the staff room', () => {
  it('seats the faces by department, those without one last, with the away lifted out', async () => {
    renderAs('admin')
    await lead()
    const desks = within(room()).getAllByRole('list').map((l) => l.getAttribute('aria-label'))
    expect(desks).toEqual(['Office', 'Science', 'No department'])
    expect(within(within(room()).getByRole('list', { name: 'Science' })).getAllByRole('listitem')).toHaveLength(2)
    expect(within(room()).getByText('anita Rai, away')).toBeInTheDocument()
    const away = screen.getByRole('region', { name: 'Away today' })
    expect(within(away).getByRole('link', { name: /anita Rai/ })).toHaveTextContent('Sick leave · today')
    expect(within(away).getByRole('link', { name: /Leave board/ })).toHaveAttribute('href', '/people/leave')
  })
})

describe('rights', () => {
  it('an organization admin: Add staff, who is away, and Waiting on you with leave and logins, one filled button', async () => {
    const user = userEvent.setup()
    renderAs('admin')
    await lead()
    expect(screen.getByRole('link', { name: 'Add staff' })).toHaveAttribute('href', '/people/staff/new')
    expect(screen.getByRole('region', { name: 'Away today' })).toBeInTheDocument()
    const waiting = screen.getByRole('region', { name: 'Waiting on you' })
    expect(within(waiting).getByText('1 leave request is waiting for you')).toBeInTheDocument()
    expect(within(waiting).getByText('dipa Rai asked first, 2 days ago.')).toBeInTheDocument()
    expect(within(waiting).getByRole('link', { name: /1 staff member can't sign in yet/ })).toHaveAttribute('href', '/people/staff?show=cantSignIn')
    expect(within(waiting).getByText('prakash Rai')).toBeInTheDocument()
    expect(screen.getAllByRole('button').filter((b) => b.className.includes('action-primary-bg'))).toHaveLength(1)
    await user.click(within(waiting).getByRole('button', { name: 'Review leave' }))
    expect(route.navigate).toHaveBeenCalledWith({ to: '/leave', search: { view: 'list', show: 'wait' } })
  })

  it('a principal: Add staff and leave to review, but no logins to give', async () => {
    renderAs('principal')
    await lead()
    expect(screen.getByRole('link', { name: 'Add staff' })).toBeInTheDocument()
    const waiting = screen.getByRole('region', { name: 'Waiting on you' })
    expect(within(waiting).getByRole('button', { name: 'Review leave' })).toBeInTheDocument()
    expect(within(waiting).queryByText(/can't sign in/)).not.toBeInTheDocument()
  })

  it('a vice principal: who is away, but no leave to decide and no Add staff', async () => {
    renderAs('vp')
    await lead()
    expect(screen.getByRole('region', { name: 'Away today' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Add staff' })).not.toBeInTheDocument()
    expect(screen.queryByText(/leave request/)).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Waiting on you' })).not.toBeInTheDocument()
    expect(getPageActions()).toBeNull()
  })

  it('a teacher: the faces only; no leave read, no away marks, no presence key, nothing waiting, no Add staff', async () => {
    renderAs('teacher')
    await lead()
    expect(api.apiGet.mock.calls.map(([u]) => u)).not.toContain(`/schools/${SCHOOL}/leave`)
    expect(within(room()).getByText('anita Rai')).toBeInTheDocument()
    expect(within(room()).queryByText(/away|not marked/)).not.toBeInTheDocument()
    expect(within(room()).queryByText(/^(In|Working)$/)).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Away today' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Waiting on you' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Add staff' })).not.toBeInTheDocument()
  })
})

describe('the page across widths', () => {
  it('gives the top bar Add staff for whoever may add staff (kit `.ih-act`, `.pact plainact`)', async () => {
    const { unmount } = renderAs('admin')
    expect(getPageActions()?.actions).toEqual([expect.objectContaining({ label: 'Add staff' })])
    unmount()
    screenSize.phone = true
    renderAs('principal')
    const [add] = getPageActions()?.actions ?? []
    expect(add).toMatchObject({ label: 'Add staff', short: 'Add staff' })
    expect(add.kind ?? 'plain').toBe('plain')
    add.onPress?.()
    expect(route.navigate).toHaveBeenCalledWith({ to: '/staff/new' })
  })

  it('on a phone keeps the faces and lists, with no filled button', async () => {
    screenSize.phone = true
    renderAs('admin')
    await lead()
    expect(room()).toBeInTheDocument()
    const waiting = screen.getByRole('region', { name: 'Waiting on you' })
    expect(within(waiting).queryByRole('button')).not.toBeInTheDocument()
    expect(within(waiting).getByRole('link', { name: /1 leave request is waiting for you/ })).toHaveAttribute('href', '/people/leave?view=list&show=wait')
  })

  it('asks for the first staff when there are none', async () => {
    api.apiGet.mockImplementation(async (url: string) => (url === '/staff' ? { items: [], hasMore: false } : { items: [] }))
    renderAs('admin')
    expect(await screen.findByRole('heading', { name: 'Add the people who work here' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add staff' })).toBeInTheDocument()
  })
})
