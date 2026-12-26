/**
 * People overview and Leave board: one roster and one school-leave read feed
 * both; the staff room band counts what Staff counts (S10-03); a waiting
 * request is approved inline; Record leave creates then approves.
 */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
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
  return { ABACContext: createContext(null), useIsTenantAdmin: () => viewer.decides, useIsSchoolLead: () => true, usePermission: (action: string) => action === 'view' || viewer.decides }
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
import LeavePage from '../leave'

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

  it('shows no zero waiting and no empty-state copy on the Leave board', async () => {
    renderUi(<LeavePage />)
    await waitFor(() => expect(screen.getAllByText("Couldn't load leave.").length).toBeGreaterThan(0))
    expect(screen.queryByText('No requests are waiting.')).not.toBeInTheDocument()
    expect(screen.queryByText('Nothing is waiting')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /waiting for you/ })).not.toBeInTheDocument()
  })
})

describe('People › Leave', () => {
  it('shows a lead who does not decide (the Vice Principal) the waiting requests with no Approve, Turn down or Record leave', async () => {
    viewer.decides = false
    renderUi(<LeavePage />)
    expect(await screen.findByRole('link', { name: /prakash Rai/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: "Approve prakash Rai's leave" })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Turn down/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Record leave' })).not.toBeInTheDocument()
  })

  it('keeps Leave to decide off the overview for a lead who does not decide', async () => {
    viewer.decides = false
    renderUi(<Overview />)
    const band = await screen.findByRole('region', { name: 'The staff room today' })
    await within(band).findByText('Working today')
    expect(within(band).queryByText('Leave to decide')).not.toBeInTheDocument()
    expect(within(band).queryByRole('link', { name: /Decide/ })).not.toBeInTheDocument()
  })

  it('approves a waiting request inline', async () => {
    const user = userEvent.setup()
    api.apiPatch.mockResolvedValue({})
    renderUi(<LeavePage />)
    await user.click(await screen.findByRole('button', { name: "Approve prakash Rai's leave" }))
    await waitFor(() => expect(api.apiPatch).toHaveBeenCalledWith('/staff/prakash/leave/w/approve', {}))
  })

  it('records leave as one create and one approval, keeping which half of the day (F-03)', async () => {
    const user = userEvent.setup()
    route.search = { rec: true }
    api.apiPost.mockResolvedValue({ leaveId: 'n1', staffId: 'anita', staffName: 'anita Rai' })
    api.apiPatch.mockResolvedValue({})
    renderUi(<LeavePage />)
    const form = await screen.findByRole('complementary', { name: 'Record leave' })
    await user.click(within(form).getByRole('combobox'))
    await user.click(await screen.findByRole('option', { name: 'anita Rai' }))
    await user.click(within(form).getByRole('radio', { name: 'Half day' }))
    expect(within(form).getByRole('radio', { name: 'Morning' })).toHaveAttribute('aria-checked', 'true')
    await user.click(within(form).getByRole('radio', { name: 'Afternoon' }))
    await user.click(within(form).getByRole('button', { name: 'Record and approve' }))
    await waitFor(() => expect(api.apiPost).toHaveBeenCalledWith('/staff/anita/leave', expect.objectContaining({ leaveType: 'sick', durationType: 'half_day_pm' })))
    await waitFor(() => expect(api.apiPatch).toHaveBeenCalledWith('/staff/anita/leave/n1/approve', { approvalNotes: 'Recorded by the office' }))
  })

  it('retries a failed approval without recording the leave twice', async () => {
    const user = userEvent.setup()
    route.search = { rec: true, who: 'anita' }
    api.apiPost.mockResolvedValue({ leaveId: 'n1', staffId: 'anita', staffName: 'anita Rai' })
    api.apiPatch.mockRejectedValueOnce(Object.assign(new Error('Server error'), { status: 500 })).mockResolvedValue({})
    renderUi(<LeavePage />)
    const form = await screen.findByRole('complementary', { name: 'Record leave' })
    await waitFor(() => expect(within(form).getByRole('combobox')).toHaveValue('anita Rai'))
    const save = within(form).getByRole('button', { name: 'Record and approve' })
    await user.click(save)
    await waitFor(() => expect(api.apiPatch).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(save).not.toBeDisabled())
    await user.click(save)
    await waitFor(() => expect(api.apiPatch).toHaveBeenCalledTimes(2))
    expect(api.apiPatch).toHaveBeenLastCalledWith('/staff/anita/leave/n1/approve', { approvalNotes: 'Recorded by the office' })
    expect(api.apiPost).toHaveBeenCalledTimes(1)
  })

  it('records afresh when the dates change after a failed approval', async () => {
    const user = userEvent.setup()
    route.search = { rec: true, who: 'anita' }
    api.apiPost.mockResolvedValueOnce({ leaveId: 'n1', staffId: 'anita', staffName: 'anita Rai' }).mockResolvedValue({ leaveId: 'n2', staffId: 'anita', staffName: 'anita Rai' })
    api.apiPatch.mockRejectedValueOnce(Object.assign(new Error('Server error'), { status: 500 })).mockResolvedValue({})
    renderUi(<LeavePage />)
    const form = await screen.findByRole('complementary', { name: 'Record leave' })
    await waitFor(() => expect(within(form).getByRole('combobox')).toHaveValue('anita Rai'))
    const save = within(form).getByRole('button', { name: 'Record and approve' })
    await user.click(save)
    await waitFor(() => expect(api.apiPatch).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(save).not.toBeDisabled())
    await user.click(within(form).getByRole('radio', { name: 'Half day' }))
    await user.click(save)
    await waitFor(() => expect(api.apiPost).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(api.apiPatch).toHaveBeenLastCalledWith('/staff/anita/leave/n2/approve', { approvalNotes: 'Recorded by the office' }))
  })

  it('browses an old month with reads of 400 days or less', async () => {
    route.search = { month: '2025-09-15' }
    renderUi(<LeavePage />)
    const reads = () => api.apiGet.mock.calls.filter(([u]) => u === `/schools/${SCHOOL}/leave`).map(([, p]) => p as { from: string; to: string })
    await waitFor(() => expect(reads()).toContainEqual({ from: '2025-09-01', to: '2025-09-30' }))
    expect(reads()).toContainEqual({ from: '2026-10-27', to: '2027-01-28' })
    for (const { from, to } of reads()) {
      expect((Date.parse(to) - Date.parse(from)) / 86_400_000 + 1).toBeLessThanOrEqual(400)
    }
  })

  it('reads the current month inside the roster window once', async () => {
    renderUi(<LeavePage />)
    await screen.findByRole('button', { name: "Approve prakash Rai's leave" })
    const reads = api.apiGet.mock.calls.filter(([u]) => u === `/schools/${SCHOOL}/leave`)
    expect(reads).toHaveLength(1)
    expect(reads[0][1]).toEqual({ from: '2026-10-27', to: '2027-01-28' })
  })

  it('opens Record leave for the person a profile hands in', async () => {
    const user = userEvent.setup()
    route.search = { rec: true, who: 'anita' }
    api.apiPost.mockResolvedValue({ leaveId: 'n1', staffId: 'anita', staffName: 'anita Rai' })
    api.apiPatch.mockResolvedValue({})
    renderUi(<LeavePage />)
    const form = await screen.findByRole('complementary', { name: 'Record leave' })
    await waitFor(() => expect(within(form).getByRole('combobox')).toHaveValue('anita Rai'))
    await user.click(within(form).getByRole('button', { name: 'Record and approve' }))
    await waitFor(() => expect(api.apiPost).toHaveBeenCalledWith('/staff/anita/leave', expect.objectContaining({ leaveType: 'sick' })))
  })
})

describe('People › Leave on the list board (S8-08)', () => {
  const many = Array.from({ length: 30 }, (_, i) => leave(`p${String(i).padStart(2, '0')}`, 'anita', { status: 'pending', staffName: `Asker ${String(i).padStart(2, '0')}`, startDate: `2026-12-${String(i + 1).padStart(2, '0')}`, endDate: `2026-12-${String(i + 1).padStart(2, '0')}` }))
  const withMany = (extra: unknown[] = []) => {
    const base = api.apiGet.getMockImplementation()!
    api.apiGet.mockImplementation(async (url: string, params?: unknown) => (url === `/schools/${SCHOOL}/leave` ? { items: [...many, ...extra], truncated: false } : base(url, params)))
  }

  it('shows 25 requests a page with the pager, and the page lives in the URL', async () => {
    withMany()
    renderUi(<LeavePage />)
    expect(await screen.findByRole('link', { name: 'Asker 00' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /^Asker / })).toHaveLength(25)
    expect(screen.getByText('1–25 of 30')).toBeInTheDocument()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Next page' }))
    expect(route.navigate.mock.calls.at(-1)![0].search({ q: 'x' })).toMatchObject({ page: 2, q: 'x' })
  })

  it('opens page 2 from the URL; a new filter goes back to page 1, opening a row keeps the page', async () => {
    withMany()
    route.search = { page: 2 }
    renderUi(<LeavePage />)
    const link = await screen.findByRole('link', { name: 'Asker 29' })
    expect(screen.getAllByRole('link', { name: /^Asker / })).toHaveLength(5)
    expect(link.getAttribute('href')).toContain('sel=p29')
    const user = userEvent.setup()
    await user.click(link)
    expect(route.navigate.mock.calls.at(-1)![0].search({ page: 2 })).toMatchObject({ sel: 'p29', page: 2 })
    await user.click(screen.getByRole('button', { name: /^All/ }))
    expect(route.navigate.mock.calls.at(-1)![0].search({ page: 2 }).page).toBeUndefined()
  })

  it('the quick look shows a real staff ID, never the record UUID (HQ QA P2)', async () => {
    const uuid = '0b6d3c1e-8f2a-4c55-9d1e-2a7b9c4e5f60'
    const base = api.apiGet.getMockImplementation()!
    api.apiGet.mockImplementation(async (url: string, params?: unknown) =>
      url === '/staff'
        ? { items: [person('anita', { staffId: uuid, staffUniqueId: uuid }), person('prakash', { staffUniqueId: 'ST-042' })], hasMore: false }
        : url === `/schools/${SCHOOL}/leave`
          ? { items: [leave('a', uuid, { staffName: 'anita Rai' }), leave('w', 'prakash', { status: 'pending' })], truncated: false }
          : base(url, params),
    )
    route.search = { f: 'all', sel: 'a' }
    const { unmount } = renderUi(<LeavePage />)
    expect((await screen.findAllByText('anita Rai', { selector: 'b' })).length).toBeGreaterThan(0)
    await waitFor(() => expect(document.body.textContent).toContain('anita'))
    expect(document.body.textContent).not.toContain(uuid)
    unmount()
    route.search = { f: 'all', sel: 'w' }
    renderUi(<LeavePage />)
    expect(await screen.findByText('ST-042')).toBeInTheDocument()
  })

  it('puts waiting requests first under All', async () => {
    route.search = { f: 'all' }
    renderUi(<LeavePage />)
    const names = (await screen.findAllByRole('link')).map((a) => a.textContent)
    expect(names[0]).toContain('prakash Rai')
    expect(names[1]).toContain('anita Rai')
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
