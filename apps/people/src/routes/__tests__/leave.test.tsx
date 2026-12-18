/**
 * People › Leave, the approved Leave board (P6): the Month view and the List
 * sheet chosen by who is looking. Whoever decides leave (manage:staff: the
 * principal, an organization admin) gets Waiting on you, bulk Approve for
 * requests that don't overlap and the Decide panel's answers; a vice
 * principal reads the same requests and decides nothing. No inline answer: a
 * row opens the panel, which shows who else is away before deciding. Record
 * leave creates then approves; the reads stay inside 400 days.
 */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { fireEvent, render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { initI18n } from '@edforge/i18n'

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
    if (url === `/schools/${SCHOOL}/leave`) return { items: [leave('a', 'anita'), leave('w', 'prakash', { status: 'pending', leaveType: 'personal', startDate: '2026-12-09', endDate: '2026-12-10', createdAt: '2026-11-25T00:00:00Z' })], truncated: false }
    if (url === `/schools/${SCHOOL}/configuration`) return { schoolId: SCHOOL, schoolDays: [0, 1, 2, 3, 4, 5] }
    if (url === `/schools/${SCHOOL}/calendar-dates`) return { items: [{ date: '2026-11-12', isHoliday: true, isInstructionalDay: false, calendarEvents: [{ eventType: 'holiday', description: 'Tihar' }] }] }
    if (url === '/audit/people') return { items: [] }
    return { items: [] }
  })
})

const heads = () => screen.getAllByRole('columnheader').map((h) => h.textContent?.trim()).filter(Boolean)
const row = (name: RegExp) => screen.getAllByRole('row').find((r) => name.test(r.textContent ?? ''))!
/** A second waiting request on today, when anita is already away. */
const overlapping = () => {
  const base = api.apiGet.getMockImplementation()!
  api.apiGet.mockImplementation(async (url: string, ...rest: unknown[]) =>
    url === `/schools/${SCHOOL}/leave`
      ? { items: [leave('a', 'anita'), leave('w', 'prakash', { status: 'pending', leaveType: 'personal', startDate: '2026-12-09', endDate: '2026-12-10' }), leave('w2', 'gita', { status: 'pending', startDate: TODAY, endDate: '2026-11-29', createdAt: '2026-11-25T00:00:00Z', reason: 'Wedding in Pokhara' })], truncated: false }
      : url === '/staff'
        ? { items: [person('anita'), person('prakash', { accessStatus: 'none' }), person('gita', { role: 'teacher' }), person('bikash', { role: 'principal', firstName: 'Bikash' })], hasMore: false }
        : base(url, ...rest),
  )
}

describe('when the school leave cannot be read', () => {
  beforeEach(() => {
    const base = api.apiGet.getMockImplementation()!
    api.apiGet.mockImplementation(async (url: string, ...rest: unknown[]) => {
      if (url === `/schools/${SCHOOL}/leave`) throw Object.assign(new Error('Forbidden'), { status: 403 })
      return base(url, ...rest)
    })
  })

  it('says so with Try again, and shows no zero waiting and no empty line', async () => {
    renderUi(<LeavePage />)
    await waitFor(() => expect(screen.getAllByText("Couldn't load leave").length).toBeGreaterThan(0))
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument()
    expect(screen.queryByText(/No leave waiting/)).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /Waiting for you/ })).not.toBeInTheDocument()
  })
})

describe('the Month view', () => {
  it('leads with what waits for a decision, away today, and the month with its closed days', async () => {
    renderUi(<LeavePage />)
    expect(await screen.findByRole('heading', { name: /Waiting for you\s*1/ })).toBeInTheDocument()
    expect(screen.getByText('1 waiting · 1 away today · 1 this month')).toBeInTheDocument()
    const waiting = screen.getByRole('button', { name: /prakash Rai/ })
    expect(waiting).toHaveTextContent('Asked')
    expect(screen.getByRole('heading', { name: 'Away today' })).toBeInTheDocument()
    const month = screen.getByRole('table', { name: 'November 2026' })
    // Saturdays are the day off; Tihar is a holiday on the school calendar.
    expect(within(month).getAllByText('Closed').length).toBeGreaterThan(0)
    expect(await within(month).findByText('Tihar · closed')).toBeInTheDocument()
    expect(within(month).getByRole('button', { name: /anita Rai, Sick/ })).toHaveTextContent('anita')
    expect(screen.getAllByRole('button', { name: 'Record leave' }).length).toBeGreaterThan(0)
  })

  it('a vice principal reads who waits on the principal, with nothing to decide or record', async () => {
    viewer.decides = false
    renderUi(<LeavePage />)
    expect(await screen.findByRole('heading', { name: /Waiting for the principal/ })).toBeInTheDocument()
    expect(screen.getByText('The principal decides leave. You can read each request.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Record leave' })).not.toBeInTheDocument()
  })

  it('a name or a waiting request opens the Decide panel', async () => {
    const user = userEvent.setup()
    renderUi(<LeavePage />)
    await user.click(await screen.findByRole('button', { name: /prakash Rai/ }))
    expect(route.navigate.mock.calls.at(-1)![0].search({})).toMatchObject({ sel: 'w' })
  })
})

describe('the List sheet', () => {
  beforeEach(() => {
    route.search = { view: 'list' }
  })

  it('a decider reads Person · Dates and days · Type · Also away those days · Asked, with Waiting on you · Coming up · Earlier', async () => {
    renderUi(<LeavePage />)
    await screen.findByText('prakash Rai')
    expect(heads()).toEqual(['Person', 'Dates and days', 'Type', 'Also away those days', 'Asked'])
    expect(screen.getByRole('button', { name: /^Waiting on you\s*1$/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Coming up\s*1$/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Earlier\s*0$/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^All\s*2$/ })).toBeInTheDocument()
    // Deciding opens the panel: no answer on the row.
    expect(within(row(/prakash Rai/)).queryByRole('button', { name: /Approve|Turn down/ })).toBeNull()
  })

  it('a vice principal reads Person · Dates · Type · Status with Coming up and Earlier, and ticks nothing', async () => {
    viewer.decides = false
    renderUi(<LeavePage />)
    await screen.findByText('prakash Rai')
    expect(heads()).toEqual(['Person', 'Dates', 'Type', 'Status'])
    expect(screen.queryByRole('button', { name: /^Waiting on you/ })).toBeNull()
    expect(screen.getByRole('button', { name: /^Coming up\s*2$/ })).toBeInTheDocument()
    expect(within(row(/prakash Rai/)).getByText('Waiting')).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).toBeNull()
  })

  it('counts who else is away on a request’s days', async () => {
    overlapping()
    renderUi(<LeavePage />)
    await screen.findByText('gita Rai')
    expect(within(row(/gita Rai/)).getByText('1 person')).toBeInTheDocument()
    expect(within(row(/prakash Rai/)).getByText('No one')).toBeInTheDocument()
  })

  it('approves picked requests together only when none overlaps', async () => {
    overlapping()
    api.apiPatch.mockResolvedValue({})
    renderUi(<LeavePage />)
    await screen.findByText('gita Rai')
    fireEvent.click(within(row(/prakash Rai/)).getByRole('checkbox'))
    const approve = () => screen.getByRole('button', { name: /^Approve 1 request|^Approve 2 requests/ }) as HTMLButtonElement
    expect(approve().disabled).toBe(false)
    fireEvent.click(within(row(/gita Rai/)).getByRole('checkbox'))
    expect(approve().disabled).toBe(true)
    fireEvent.click(within(row(/gita Rai/)).getByRole('checkbox'))
    fireEvent.click(approve())
    await waitFor(() => expect(api.apiPatch).toHaveBeenCalledWith('/staff/prakash/leave/w/approve', {}))
    expect(api.apiPatch).toHaveBeenCalledTimes(1)
  })
})

describe('the Decide panel', () => {
  it('shows who else is away before the answer, and approves the days it names', async () => {
    overlapping()
    route.search = { sel: 'w2' }
    api.apiPatch.mockResolvedValue({})
    const user = userEvent.setup()
    renderUi(<LeavePage />)
    const panel = await screen.findByRole('dialog', { name: 'Leave request' })
    expect(within(panel).getByText('“Wedding in Pokhara”')).toBeInTheDocument()
    const away = within(panel).getByRole('region', { name: 'Also away those days' })
    expect(within(away).getByText('anita Rai')).toBeInTheDocument()
    expect(within(panel).getByText('anita Rai is also away those days.')).toBeInTheDocument()
    expect(within(panel).queryByText(/left|allowance|balance/i)).toBeNull()
    await user.click(within(panel).getByRole('button', { name: 'Approve 2 days' }))
    await waitFor(() => expect(api.apiPatch).toHaveBeenCalledWith('/staff/gita/leave/w2/approve', {}))
    await waitFor(() => expect(route.navigate.mock.calls.at(-1)![0].search({ sel: 'w2' })).toMatchObject({ sel: undefined }))
  })

  it('turning down asks for one reason the person sees, and nothing else', async () => {
    route.search = { sel: 'w' }
    api.apiPatch.mockResolvedValue({})
    const user = userEvent.setup()
    renderUi(<LeavePage />)
    const panel = await screen.findByRole('dialog', { name: 'Leave request' })
    await user.click(within(panel).getByRole('button', { name: 'Turn down' }))
    expect(within(panel).getAllByRole('textbox')).toHaveLength(1)
    expect(within(panel).getByText('prakash sees this.')).toBeInTheDocument()
    const confirm = within(panel).getByRole('button', { name: 'Turn down' })
    expect(confirm).toBeDisabled()
    await user.type(within(panel).getByRole('textbox'), 'Exam week')
    await user.click(confirm)
    await waitFor(() => expect(api.apiPatch).toHaveBeenCalledWith('/staff/prakash/leave/w/reject', { rejectionReason: 'Exam week' }))
  })

  it('keeps the panel open and says nothing changed when the answer fails', async () => {
    route.search = { sel: 'w' }
    api.apiPatch.mockRejectedValue(Object.assign(new Error('Server error'), { status: 500 }))
    const user = userEvent.setup()
    renderUi(<LeavePage />)
    const panel = await screen.findByRole('dialog', { name: 'Leave request' })
    await user.click(within(panel).getByRole('button', { name: 'Approve 2 days' }))
    expect(await within(panel).findByText(/Couldn't approve just now. Nothing changed/)).toBeInTheDocument()
  })

  it('a vice principal reads the request read-only and is told who decides', async () => {
    overlapping()
    viewer.decides = false
    route.search = { sel: 'w2' }
    renderUi(<LeavePage />)
    const panel = await screen.findByRole('dialog', { name: 'Leave request' })
    expect(within(panel).getByText('anita Rai')).toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: /Approve|Turn down|Cancel leave/ })).toBeNull()
    expect(within(panel).getByText('Bikash Rai')).toBeInTheDocument()
    expect(panel).toHaveTextContent('Waiting for Bikash Rai, the principal, to decide.')
  })

  it('never shows the record UUID of a person', async () => {
    const uuid = '0b6d3c1e-8f2a-4c55-9d1e-2a7b9c4e5f60'
    const base = api.apiGet.getMockImplementation()!
    api.apiGet.mockImplementation(async (url: string, params?: unknown) =>
      url === '/staff'
        ? { items: [person('anita', { staffId: uuid, staffUniqueId: uuid })], hasMore: false }
        : url === `/schools/${SCHOOL}/leave`
          ? { items: [leave('a', uuid, { staffName: 'anita Rai' })], truncated: false }
          : base(url, params),
    )
    route.search = { sel: 'a' }
    renderUi(<LeavePage />)
    await screen.findByRole('dialog', { name: 'Leave request' })
    expect(document.body.textContent).not.toContain(uuid)
  })
})

describe('Record leave and the reads', () => {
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
    await screen.findByRole('button', { name: /prakash Rai/ })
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
