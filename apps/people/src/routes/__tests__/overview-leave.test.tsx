/**
 * People overview and Leave board: one roster and one school-leave read feed
 * both; the staff room band counts what Staff counts (S10-03).
 * The Leave place itself is leave.test.tsx.
 */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, screen, within, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { initI18n } from '@edforge/i18n'
import { getPageActions } from '@edforge/config/phone-chrome'

const SCHOOL = 'school-hill'
const TODAY = '2026-11-27'
const api = vi.hoisted(() => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPatch: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn() }))
const route = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }))
vi.mock('../../lib/api', () => api)
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => route.navigate,
  useSearch: () => route.search,
  useRouter: () => ({ buildLocation: (o: { to: string }) => ({ publicHref: `/people${o.to}` }) }),
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}))
vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => SCHOOL }))
// `decides`: holds manage:staff, as the Principal and a TenantAdmin do; a VicePrincipal leads but does not (useStaffRights.test).
const viewer = vi.hoisted(() => ({ decides: true }))
vi.mock('@edforge/abac', async () => {
  const { createContext } = await import('react')
  return { ABACContext: createContext(null), useAcadFlag: () => false, useIsTenantAdmin: () => viewer.decides, useIsSchoolLead: () => true, usePermission: (action: string) => action === 'view' || viewer.decides }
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
  role: 'admin_staff', employmentType: 'full_time', employmentStatus: 'active', accessStatus: 'active', primarySchoolId: SCHOOL, hireDate: '2020-01-01', ...over,
})
const leave = (id: string, staffId: string, over: Record<string, unknown> = {}) => ({
  leaveId: id, staffId, staffName: `${staffId} Rai`, leaveType: 'sick', startDate: TODAY, endDate: TODAY, durationType: 'full_day', totalDays: 1, status: 'approved', ...over,
})

function renderUi(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  viewer.decides = true
  route.search = {}
  screenSize.phone = false
  api.apiGet.mockImplementation(async (url: string) => {
    if (url === '/staff') return { items: [person('anita'), person('prakash', { accessStatus: 'none' }), person('bibhuti', { employmentStatus: 'terminated' })], hasMore: false }
    if (url === `/schools/${SCHOOL}/leave`) return { items: [leave('a', 'anita'), leave('w', 'prakash', { status: 'pending', leaveType: 'personal', startDate: '2026-12-09', endDate: '2026-12-10' })], truncated: false }
    if (url === `/schools/${SCHOOL}/configuration`) return { schoolId: SCHOOL, schoolDays: [0, 1, 2, 3, 4, 5] }
    if (url === '/audit/people') return { items: [] }
    return { items: [] }
  })
})

describe('People overview (S10-03)', () => {
  it('draws the staff room: who works today and who is away, who cannot sign in and the leave to decide', async () => {
    renderUi(<Overview />)
    const band = await screen.findByRole('region', { name: 'The staff room today' })
    await within(band).findByText('Working today')
    expect(within(band).queryByRole('list', { name: 'Staff on staff today' })).not.toBeInTheDocument()
    const columns = within(band).getAllByText(/^(Can't sign in|Leave to decide|Working today|Logins)$/).map((el) => el.textContent)
    expect(columns.indexOf('Leave to decide')).toBeLessThan(columns.indexOf('Working today'))
    const whoIn = screen.getByRole('region', { name: "Who's in today" })
    expect(within(whoIn).getByRole('list', { name: 'Staff on staff today' }).children).toHaveLength(2)
    expect(within(whoIn).getByRole('link', { name: 'anita Rai, away' })).toHaveAttribute('href', '/people/staff')
    expect(within(band).getByText('anita Rai (sick)')).toBeInTheDocument()
    expect(within(band).getByText('Leave to decide')).toBeInTheDocument()
    expect(within(band).getByText('prakash Rai · 2026-12-09–2026-12-10')).toBeInTheDocument()
    expect(within(band).getByRole('link', { name: /Decide/ })).toHaveAttribute('href', '/people/leave')
    expect(within(screen.getByRole('region', { name: 'Leave this week' })).getAllByText('anita Rai').length).toBeGreaterThan(0)
    expect(screen.getByRole('link', { name: /Users, access and roles are set up in Settings/ })).toHaveAttribute('href', '/settings/organization/access')
  })

  it('gives the top bar Add staff for whoever may add staff (kit `.ih-act`, `.pact plainact`)', async () => {
    const { unmount } = renderUi(<Overview />)
    expect(getPageActions()?.actions).toEqual([expect.objectContaining({ label: 'Add staff' })])
    unmount()
    screenSize.phone = true
    const phone = renderUi(<Overview />)
    const [add] = getPageActions()?.actions ?? []
    expect(add).toMatchObject({ label: 'Add staff', short: 'Add staff' })
    expect(add.kind ?? 'plain').toBe('plain')
    add.onPress?.()
    expect(route.navigate).toHaveBeenCalledWith({ to: '/staff/new' })
    phone.unmount()
    viewer.decides = false
    renderUi(<Overview />)
    expect(getPageActions()).toBeNull()
  })

  it("leaves Who's in today off a phone", async () => {
    screenSize.phone = true
    renderUi(<Overview />)
    const band = await screen.findByRole('region', { name: 'The staff room today' })
    await within(band).findByText('Working today')
    expect(screen.queryByRole('region', { name: "Who's in today" })).not.toBeInTheDocument()
  })

  it('has no In today column and no attendance link while the school has staff attendance off', async () => {
    renderUi(<Overview />)
    const band = await screen.findByRole('region', { name: 'The staff room today' })
    await within(band).findByText('Working today')
    expect(within(band).queryByText('In today')).not.toBeInTheDocument()
    expect(within(band).queryByRole('link', { name: /attendance/i })).not.toBeInTheDocument()
  })

  it('shows In today, linked to the staff attendance day list, when the school keeps it', async () => {
    const base = api.apiGet.getMockImplementation()!
    api.apiGet.mockImplementation(async (url: string, ...rest: unknown[]) => {
      if (url === `/schools/${SCHOOL}/configuration`) return { schoolId: SCHOOL, schoolDays: [0, 1, 2, 3, 4, 5], features: { staffAttendance: true } }
      if (url === `/schools/${SCHOOL}/staff-attendance`) return { enabled: true, days: [] }
      return base(url, ...rest)
    })
    renderUi(<Overview />)
    const band = await screen.findByRole('region', { name: 'The staff room today' })
    await within(band).findByText('In today')
    expect(within(band).getByText('Not marked')).toBeInTheDocument()
    expect(within(band).getByRole('link', { name: /Take attendance/ })).toHaveAttribute('href', '/people/attendance')
    expect(api.apiGet.mock.calls.filter(([u]) => u === `/schools/${SCHOOL}/configuration`)).toHaveLength(1)
  })

  it('has no "Coming soon" or "Not set up yet" marker', async () => {
    renderUi(<Overview />)
    await screen.findByText('Working today')
    expect(screen.queryByText(/Coming soon|Not set up yet/)).not.toBeInTheDocument()
  })
})

describe('when the school leave cannot be read', () => {
  beforeEach(() => {
    const base = api.apiGet.getMockImplementation()!
    api.apiGet.mockImplementation(async (url: string, ...rest: unknown[]) => {
      if (url === `/schools/${SCHOOL}/leave`) throw Object.assign(new Error('Forbidden'), { status: 403 })
      return base(url, ...rest)
    })
  })

  it('says leave could not be loaded on the overview instead of "no one is on leave"', async () => {
    renderUi(<Overview />)
    const week = await screen.findByRole('region', { name: 'Leave this week' })
    await waitFor(() => expect(within(week).getByText("Couldn't load leave.")).toBeInTheDocument())
    expect(within(week).queryByText('No one is on leave this week.')).not.toBeInTheDocument()
    expect(screen.queryByText('Leave to decide')).not.toBeInTheDocument()
  })

  it('counts nobody as working when no attendance is kept', async () => {
    renderUi(<Overview />)
    const band = await screen.findByRole('region', { name: 'The staff room today' })
    await waitFor(() => expect(within(band).getByText('Not known')).toBeInTheDocument())
    expect(band).not.toHaveTextContent(/Working today\s*\d/)
  })
})

describe('Leave to decide', () => {
  it('keeps Leave to decide off the overview for a lead who does not decide', async () => {
    viewer.decides = false
    renderUi(<Overview />)
    const band = await screen.findByRole('region', { name: 'The staff room today' })
    await within(band).findByText('Working today')
    expect(within(band).queryByText('Leave to decide')).not.toBeInTheDocument()
    expect(within(band).queryByRole('link', { name: /Decide/ })).not.toBeInTheDocument()
  })
})

describe('the working figure when the school leave cannot be read', () => {
  it('counts nobody as working when no attendance is kept', async () => {
    const base = api.apiGet.getMockImplementation()!
    api.apiGet.mockImplementation(async (url: string, ...rest: unknown[]) => {
      if (url === `/schools/${SCHOOL}/leave`) throw Object.assign(new Error('Forbidden'), { status: 403 })
      return base(url, ...rest)
    })
    renderUi(<Overview />)
    await waitFor(() => expect(screen.getByText('Not known')).toBeInTheDocument())
    expect(document.body).not.toHaveTextContent(/Working today\s*\d/)
  })
})
